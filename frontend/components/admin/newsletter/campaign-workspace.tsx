"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { EditorialContent } from "@/content/editorial-fr";
import type { NewsletterContent } from "@/content/newsletter-fr";
import { blocksToDoc, docToBlocks, plainText } from "@/lib/editorial-document";
import type { EditorialBlock, EditorialMedia } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { normalizeNewsletterLine } from "@/lib/newsletter-line";
import {
  adminDateTime, campaignImageSrc, emptyCampaignContent, instantToParis, parisToInstant,
  type Audience, type Campaign, type CampaignStats, type EmailPreview,
} from "@/lib/newsletter-types";
import { BlockHandle } from "../editor/block-handle";
import { ConfirmDialog, Dialog, LinkDialog, MediaDialog } from "../editor/dialogs";
import { editorExtensions } from "../editor/extensions";
import { uploadImage, type FieldIssue } from "../editor/operations";
import { EditorToolbar } from "../editor/toolbar";
import { useAutosave, type SaveState } from "../editor/use-autosave";
import { newsletterOperate } from "./operations";
import { AdminIcon } from "../shell/admin-icon";

type Texts = NewsletterContent["admin"];
type Props = {
  locale: Locale; csrf: string; initial: Campaign; audience: Audience; media: EditorialMedia[];
  texts: Texts; editorTexts: EditorialContent; canDelete: boolean; canUpload: boolean;
};
type Fields = { enabled: boolean; subject: string; preheader: string };
type DialogName = "link" | "image" | "preview" | "test" | "schedule" | "cancel" | "delete" | null;
type Notice = { text: string; tone: "status" | "alert" } | null;
type Issue = { field: string; text: string };
const languages: Locale[] = ["fr", "en"];

function fieldsOf(campaign: Campaign): Record<Locale, Fields> {
  const entry = (language: Locale) => {
    const version = campaign.versions.find(item => item.locale === language);
    const content = version?.content ?? emptyCampaignContent;
    return { enabled: version?.enabled ?? false, subject: content.subject, preheader: content.preheader };
  };
  return { fr: entry("fr"), en: entry("en") };
}
const blocksOf = (campaign: Campaign, language: Locale) =>
  campaign.versions.find(item => item.locale === language)?.content.blocks ?? [];

/** What prevents sending, with the same rules as the API. */
function campaignIssues(fields: Record<Locale, Fields>, blocks: Record<Locale, EditorialBlock[]>, media: Set<string>, texts: Texts): Issue[] {
  const t = texts.workspace.issues, issues: Issue[] = [];
  if (!languages.some(language => fields[language].enabled)) issues.push({ field: "languages", text: t.languages });
  for (const language of languages) {
    if (!fields[language].enabled) continue;
    const name = texts.languages[language], say = (text: string, number?: number) =>
      text.replace("{language}", name).replace("{number}", String(number ?? ""));
    if (!fields[language].subject.trim()) issues.push({ field: `${language}.subject`, text: say(t.subject) });
    if (!blocks[language].length) issues.push({ field: `${language}.blocks`, text: say(t.blocks) });
    blocks[language].forEach((block, index) => {
      if (block.type === "image") {
        if (!media.has(block.media_id)) issues.push({ field: `${language}.blocks.${index}.media_id`, text: say(t.image, index + 1) });
        if (!block.alt.trim()) issues.push({ field: `${language}.blocks.${index}.alt`, text: say(t.alt, index + 1) });
        return;
      }
      const texts = block.type === "paragraph" || block.type === "quote" ? [plainText(block.content)]
        : block.type === "list" ? block.items.map(plainText) : block.type === "table" ? block.rows.flat().map(plainText)
        : block.type === "code" ? [block.code] : [block.text];
      const filled = texts.map(text => text.trim()).filter(Boolean).length;
      if (block.type === "list" ? filled < texts.length || !texts.length : !filled) issues.push({ field: `${language}.blocks.${index}`, text: say(t.block, index + 1) });
    });
  }
  return issues;
}

/** Message of an issue returned by the API. */
function serverIssue(issue: FieldIssue, texts: Texts): Issue {
  // Schema validation includes `.content`; business validation already uses the UI paths.
  const field = issue.field.replace(/^(fr|en)\.content\./, "$1.");
  const t = texts.workspace.issues;
  const line = /^(fr|en)\.(subject|preheader)$/.exec(field);
  if (line && issue.code !== "required") {
    const [, language, name] = line;
    return { field, text: t.singleLine.replace("{language}", texts.languages[language as Locale])
      .replace("{field}", name === "subject" ? texts.workspace.subject : texts.workspace.preheader) };
  }
  const match = /^(fr|en)\.(subject|blocks)(?:\.(\d+)(?:\.(alt|media_id))?)?$/.exec(field);
  if (match) {
    const [, language, kind, index, detail] = match, number = String(Number(index) + 1);
    const text = kind === "subject" ? t.subject : index === undefined ? t.blocks : detail === "alt" ? t.alt : detail === "media_id" ? t.image : t.block;
    return { field, text: text.replace("{language}", texts.languages[language as Locale]).replace("{number}", number) };
  }
  return { field: issue.field, text: issue.field === "languages" ? t.languages : issue.field === "scheduled_at" ? t.scheduledAt : t.invalid };
}

function saveLabel(state: SaveState, texts: EditorialContent, locale: Locale) {
  const s = texts.saveState;
  if (state.kind === "saved") return state.at ? s.savedAt.replace("{time}", new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: "Europe/Paris" }).format(state.at)) : s.saved;
  return s[state.kind];
}

export function CampaignWorkspace({ locale, csrf, initial, audience: initialAudience, media: initialMedia, texts, editorTexts, canDelete, canUpload }: Props) {
  const w = texts.workspace, id = initial.id, tabsId = useId(), hintId = useId();
  const [info, setInfo] = useState(initial), [audience, setAudience] = useState(initialAudience);
  const [name, setName] = useState(initial.name), [fields, setFields] = useState(() => fieldsOf(initial));
  const [tab, setTab] = useState<Locale>(() => initial.versions.find(item => item.enabled)?.locale ?? "fr");
  const [dialog, setDialog] = useState<DialogName>(null), [notice, setNotice] = useState<Notice>(null);
  const [serverIssues, setServerIssues] = useState<Issue[]>([]), [busy, setBusy] = useState(false), [version, setVersion] = useState(0);
  const [media, setMedia] = useState(initialMedia);
  const editable = info.status === "draft";
  const revision = useRef(initial.revision), state = useRef({ name, fields });
  const editors = useRef<Record<Locale, Editor | null>>({ fr: null, en: null });
  const mediaIds = useRef(new Set(initialMedia.map(item => item.id))), insertPosition = useRef<number | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const [startBlocks] = useState(() => ({ fr: blocksOf(initial, "fr"), en: blocksOf(initial, "en") }));

  const draftOf = useCallback(() => {
    const { name: currentName, fields: current } = state.current;
    const versionOf = (language: Locale) => {
      const editor = editors.current[language];
      return { enabled: current[language].enabled, content: {
        subject: current[language].subject, preheader: current[language].preheader,
        blocks: editor ? docToBlocks(editor.getJSON()) : startBlocks[language],
      } };
    };
    return { name: currentName, fr: versionOf("fr"), en: versionOf("en") };
  }, [startBlocks]);
  const serialize = useCallback(() => JSON.stringify(draftOf()), [draftOf]);
  const applyInfo = useCallback((next: Campaign) => { setInfo(next); revision.current = next.revision; }, []);
  const persist = useCallback(async (json: string) => {
    const result = await newsletterOperate<{ campaign: Campaign }>(locale, csrf, { action: "save", id, revision: revision.current, ...JSON.parse(json) });
    if (result.ok) { applyInfo(result.campaign); setServerIssues([]); }
    else if (result.status === 422) setServerIssues(result.fields.map(issue => serverIssue(issue, texts)));
    return result;
  }, [applyInfo, csrf, id, locale, texts]);
  const autosave = useAutosave({ serialize, persist, enabled: editable, leaveMessage: w.leaveConfirm });

  const uploadMedia = useCallback(async (file: File) => {
    const result = await uploadImage<{ media: EditorialMedia }>(locale, csrf, file);
    if (!result.ok) return null;
    mediaIds.current.add(result.media.id);
    setMedia(current => [result.media, ...current]);
    return result.media;
  }, [csrf, locale]);
  const onFiles = useCallback(async (files: File[], position: number | null) => {
    const editor = editors.current[tab];
    if (!canUpload || !editor) { setNotice({ text: editorTexts.mediaDialog.noPermission, tone: "alert" }); return; }
    for (const file of files) {
      const created = await uploadMedia(file);
      if (!created) { setNotice({ text: editorTexts.mediaDialog.uploadFailed, tone: "alert" }); return; }
      const node = { type: "editorialImage", attrs: { mediaId: created.id, alt: "", caption: "" } };
      if (position === null) editor.chain().focus().insertContent(node).run(); else editor.chain().focus().insertContentAt(position, node).run();
    }
  }, [canUpload, editorTexts, tab, uploadMedia]);
  const onFilesRef = useRef(onFiles);
  useEffect(() => { onFilesRef.current = onFiles; }, [onFiles]);

  // The refs are handed to the editors, not read here: node views and file events read them later.
  // eslint-disable-next-line react-hooks/refs
  const extensions = useMemo(() => editorExtensions({
    locale, texts: editorTexts, mediaIds, placeholder: w.placeholder, onFiles: onFilesRef,
    imageSrc: (mediaId: string) => campaignImageSrc(locale, mediaId),
  }), [locale, editorTexts, w.placeholder]);
  const editorOptions = (language: Locale) => ({
    extensions, content: blocksToDoc(startBlocks[language]), editable, immediatelyRender: false,
    editorProps: { attributes: { class: "article-body editor-content", role: "textbox", "aria-multiline": "true",
      "aria-label": `${w.placeholder} (${texts.languages[language]})`, "aria-describedby": hintId, lang: language } },
    onUpdate: () => { setVersion(value => value + 1); autosave.markDirty(); },
    onBlur: () => void autosave.flush(),
  });
  const editorFr = useEditor(editorOptions("fr"), [extensions]);
  const editorEn = useEditor(editorOptions("en"), [extensions]);
  const editor = tab === "fr" ? editorFr : editorEn;
  useEffect(() => {
    editors.current = { fr: editorFr, en: editorEn };
    // The converted documents are the baseline: opening a campaign never saves it by itself.
    if (editorFr && editorEn) autosave.reset(serialize());
  }, [editorFr, editorEn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { state.current = { name, fields }; autosave.markDirty(); }, [name, fields]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { editorFr?.setEditable(editable); editorEn?.setEditable(editable); }, [editable, editorFr, editorEn]);
  useEffect(() => {
    // The actions menu closes with Escape, returning the focus to its button, or with a click outside.
    const close = (event: MouseEvent | globalThis.KeyboardEvent) => {
      const details = menu.current;
      if (!details?.open) return;
      if (event instanceof globalThis.KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false;
        details.querySelector("summary")?.focus();
      } else if (!details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);
  useEffect(() => {
    // While sending, the follow-up refreshes itself.
    if (info.status !== "sending" && info.status !== "scheduled") return;
    const timer = setInterval(async () => {
      const result = await newsletterOperate<{ campaign: Campaign }>(locale, csrf, { action: "read", id });
      if (result.ok) applyInfo(result.campaign);
    }, 10_000);
    return () => clearInterval(timer);
  }, [info.status, applyInfo, csrf, id, locale]);

  const savingStopped = ["conflict", "archived", "tooLarge", "session"].includes(autosave.state.kind);
  const saveNow = async () => {
    if (!editable || savingStopped) return;
    if (await autosave.flush()) setNotice({ text: w.saved, tone: "status" });
  };
  const saveRef = useRef(saveNow);
  useEffect(() => { saveRef.current = saveNow; });
  useEffect(() => {
    // Ctrl+S (Cmd+S) saves the campaign instead of saving the web page.
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      void saveRef.current();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  const setField = (language: Locale, key: keyof Fields, value: string | boolean) => {
    const next = typeof value === "string" ? normalizeNewsletterLine(value) : value;
    if (next === fields[language][key]) return;
    setServerIssues(current => current.filter(issue => issue.field !== `${language}.${key}`));
    setFields(current => ({ ...current, [language]: { ...current[language], [key]: next } }));
  };
  const pasteLine = (event: ClipboardEvent<HTMLInputElement>, language: Locale, key: "subject" | "preheader") => {
    const value = event.clipboardData.getData("text/plain"), normalized = normalizeNewsletterLine(value);
    if (value === normalized) return;
    // Text inputs strip newlines before onChange; handle paste first to retain word separation.
    event.preventDefault();
    const input = event.currentTarget, start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
    setField(language, key, input.value.slice(0, start) + normalized + input.value.slice(end));
    requestAnimationFrame(() => input.setSelectionRange(start + normalized.length, start + normalized.length));
  };
  const blocks = useMemo(() => ({
    fr: editorFr && version >= 0 ? docToBlocks(editorFr.getJSON()) : startBlocks.fr,
    en: editorEn && version >= 0 ? docToBlocks(editorEn.getJSON()) : startBlocks.en,
  }), [editorFr, editorEn, version, startBlocks]);
  const issues = useMemo(() => campaignIssues(fields, blocks, new Set(media.map(item => item.id)), texts), [fields, blocks, media, texts]);

  const failureText = (status: number) => status === 401 || status === 403 ? texts.forbidden : status === 409 ? w.conflictText : texts.failure;
  const transition = async (action: "unschedule" | "pause" | "resume" | "cancel", message: string) => {
    setBusy(true);
    const result = await newsletterOperate<{ campaign: Campaign }>(locale, csrf, { action, id, revision: revision.current, confirmed: true });
    setBusy(false);
    setDialog(null);
    if (!result.ok) { setNotice({ text: failureText(result.status), tone: "alert" }); return; }
    applyInfo(result.campaign);
    if (action === "unschedule") autosave.reset(serialize());
    setNotice({ text: message, tone: "status" });
  };
  const remove = async () => {
    const result = await newsletterOperate(locale, csrf, { action: "delete", id, confirmed: true });
    if (result.ok) { autosave.leave(`/${locale}/admin/newsletter/campaigns?notice=deleted`); return; }
    setDialog(null);
    setNotice({ text: failureText(result.status), tone: "alert" });
  };
  const flushFirst = async () => {
    if (!editable) return true;
    if (await autosave.flush()) return true;
    setNotice({ text: editorTexts.saveState.error, tone: "alert" });
    return false;
  };
  const openDialog = async (name: DialogName) => {
    if (!(await flushFirst())) return;
    if (name === "schedule") {
      const result = await newsletterOperate<{ audience: Audience }>(locale, csrf, { action: "audience" });
      if (result.ok) setAudience(result.audience);
    }
    setDialog(name);
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const next = tab === "fr" ? "en" : "fr";
    setTab(next);
    document.getElementById(`${tabsId}-tab-${next}`)?.focus();
  };

  const date = (iso: string) => adminDateTime(locale, iso);
  const visibleIssues = [...serverIssues.filter(issue => !issues.some(item => item.field === issue.field)), ...issues];
  const launched = !!info.launched_at;
  return <div className="workspace campaign-workspace">
    <div className="workspace-bar" role="region" aria-label={w.region}>
      <a className="admin-back" href={`/${locale}/admin/newsletter/campaigns`}><AdminIcon name="arrowLeft" />{w.back}</a>
      <span className={`status-chip campaign-${info.status}`}>{texts.campaignStatuses[info.status]}</span>
      <p className={`workspace-save save-${autosave.state.kind}`} role="status" aria-live="polite">{editable ?
        autosave.state.kind === "error" && autosave.state.status === 422 ? w.validationError : saveLabel(autosave.state, editorTexts, locale) : ""}</p>
      <div className="workspace-actions">
        {editable && <button type="button" className="button admin-secondary" disabled={busy || savingStopped}
          aria-keyshortcuts="Control+S Meta+S" onClick={() => void saveNow()}>{w.save}</button>}
        <button type="button" className="button admin-secondary" disabled={busy} onClick={() => void openDialog("preview")}>{w.preview}</button>
        {(editable || info.status === "scheduled") && <button type="button" className="button admin-secondary" disabled={busy}
          onClick={() => void openDialog("test")}>{w.test}</button>}
        {editable && <button type="button" className="button admin-primary" disabled={busy || savingStopped}
          onClick={() => void openDialog("schedule")}>{w.schedule}</button>}
        {info.status === "scheduled" && <button type="button" className="button admin-primary" disabled={busy}
          onClick={() => void transition("unschedule", texts.notices.unscheduled)}>{w.unschedule}</button>}
        {info.status === "sending" && <button type="button" className="button admin-primary" disabled={busy}
          onClick={() => void transition("pause", texts.notices.paused)}>{w.pause}</button>}
        {info.status === "paused" && <button type="button" className="button admin-primary" disabled={busy}
          onClick={() => void transition("resume", texts.notices.resumed)}>{w.resume}</button>}
        {(["scheduled", "sending", "paused"].includes(info.status) || (editable && canDelete)) && <details className="workspace-more" ref={menu}>
          <summary>{w.moreActions}</summary>
          <div className="workspace-menu" onClick={event => { if ((event.target as Element).closest("button") && menu.current) menu.current.open = false; }}>
            {["scheduled", "sending", "paused"].includes(info.status) && <button type="button" className="danger" onClick={() => setDialog("cancel")}>{w.cancel}</button>}
            {editable && canDelete && <button type="button" className="danger" onClick={() => setDialog("delete")}>{w.remove}</button>}
          </div>
        </details>}
      </div>
    </div>
    {notice && <p className="admin-notice" role={notice.tone}>{notice.text}</p>}
    {!editable && <div className="workspace-banner" role="status"><p>{["sent", "cancelled"].includes(info.status) ? w.finishedBanner : w.lockedBanner}</p></div>}
    {autosave.state.kind === "conflict" && <div className="workspace-banner is-alert" role="alert">
      <h2>{w.conflictTitle}</h2><p>{w.conflictText}</p>
      <button type="button" className="button admin-primary" onClick={() => autosave.leave(location.href)}>{w.reload}</button>
    </div>}
    {autosave.state.kind === "session" && <p className="admin-notice" role="alert"><a href={`/${locale}/admin/login`}>{editorTexts.saveState.session}</a></p>}
    <div className="workspace-grid">
      <div className="workspace-main">
        <div className="campaign-tabs" role="tablist" aria-label={w.contentLanguage}>
          {languages.map(language => <button key={language} type="button" role="tab" id={`${tabsId}-tab-${language}`}
            aria-selected={tab === language} aria-controls={`${tabsId}-panel-${language}`} tabIndex={tab === language ? 0 : -1}
            onClick={() => setTab(language)} onKeyDown={onTabKey}>
            {texts.languages[language]}
            <span className={`campaign-tab-mark${fields[language].enabled ? " is-enabled" : ""}`} aria-hidden="true">{fields[language].enabled ? "✓" : "—"}</span>
            {!fields[language].enabled && <span className="visually-hidden"> ({w.audienceDisabled})</span>}
          </button>)}
        </div>
        {languages.map(language => {
          const current = fields[language], panelEditor = language === "fr" ? editorFr : editorEn, prefix = `${tabsId}-${language}`;
          const subjectIssue = visibleIssues.find(issue => issue.field === `${language}.subject`);
          const preheaderIssue = visibleIssues.find(issue => issue.field === `${language}.preheader`);
          return <div key={language} role="tabpanel" id={`${tabsId}-panel-${language}`} aria-labelledby={`${tabsId}-tab-${language}`}
            hidden={tab !== language} lang={language} className="campaign-panel">
            <label className="editorial-check campaign-enable">
              <input type="checkbox" checked={current.enabled} disabled={!editable} onChange={event => setField(language, "enabled", event.target.checked)}
                aria-describedby={`${prefix}-enable-hint`} />{w.send}
            </label>
            <p id={`${prefix}-enable-hint`} className="admin-hint">{w.sendHint}</p>
            <div className="admin-field">
              <label htmlFor={`${prefix}-subject`}>{w.subject}</label>
              <input id={`${prefix}-subject`} value={current.subject} maxLength={200} readOnly={!editable} placeholder={w.subjectPlaceholder}
                onChange={event => setField(language, "subject", event.target.value)} onPaste={event => pasteLine(event, language, "subject")}
                aria-invalid={!!subjectIssue || undefined} aria-describedby={subjectIssue ? `${prefix}-subject-error` : undefined} />
              {subjectIssue && <p id={`${prefix}-subject-error`} className="form-error">{subjectIssue.text}</p>}
            </div>
            <div className="admin-field">
              <label htmlFor={`${prefix}-preheader`}>{w.preheader}</label>
              <input id={`${prefix}-preheader`} value={current.preheader} maxLength={200} readOnly={!editable}
                onChange={event => setField(language, "preheader", event.target.value)} onPaste={event => pasteLine(event, language, "preheader")}
                aria-invalid={!!preheaderIssue || undefined}
                aria-describedby={`${prefix}-preheader-hint${preheaderIssue ? ` ${prefix}-preheader-error` : ""}`} />
              <p id={`${prefix}-preheader-hint`} className="admin-hint">{w.preheaderHint}</p>
              {preheaderIssue && <p id={`${prefix}-preheader-error`} className="form-error">{preheaderIssue.text}</p>}
            </div>
            {panelEditor ? <>
              {tab === language && editable && <>
                <EditorToolbar editor={panelEditor} texts={editorTexts} controls={`${prefix}-editor`} onLink={() => setDialog("link")}
                  onImage={() => { insertPosition.current = panelEditor.state.selection.to; setDialog("image"); }} />
                <p id={hintId} className="admin-hint workspace-shortcuts">{editorTexts.toolbar.shortcuts}</p>
              </>}
              <div className="editor-frame" id={`${prefix}-editor`}>
                {tab === language && editable && <BlockHandle editor={panelEditor} texts={editorTexts} />}
                <EditorContent editor={panelEditor} />
              </div>
            </> : <div className="editor-frame editor-loading" aria-busy="true" />}
          </div>;
        })}
        {editor && <LinkDialog editor={editor} open={dialog === "link"} onClose={() => setDialog(null)} texts={editorTexts} />}
      </div>
      <aside className="workspace-panel" aria-label={w.panel}>
        <section className="workspace-section">
          <div className="admin-field">
            <label htmlFor={`${tabsId}-name`}>{w.name}</label>
            <input id={`${tabsId}-name`} value={name} maxLength={120} readOnly={!editable} onChange={event => setName(event.target.value)}
              aria-describedby={`${tabsId}-name-hint`} />
            <p id={`${tabsId}-name-hint`} className="admin-hint">{w.nameHint}</p>
          </div>
        </section>
        <section className="workspace-section">
          <h2>{w.audience}</h2>
          <dl className="workspace-facts">{languages.map(language => <div key={language} className="contents">
            <dt>{texts.languages[language]}</dt><dd>{audience[language]}{!fields[language].enabled && ` (${w.audienceDisabled})`}</dd>
          </div>)}</dl>
        </section>
        <section className="workspace-section">
          <h2>{w.scheduling}</h2>
          <p>{info.completed_at ? w.completedAt.replace("{date}", date(info.completed_at))
            : info.launched_at ? w.launchedAt.replace("{date}", date(info.launched_at))
            : info.scheduled_at ? w.scheduledFor.replace("{date}", date(info.scheduled_at)) : w.notScheduled}</p>
        </section>
        {editable && <section className="workspace-section workspace-checklist">
          <h2>{w.checklist}</h2>
          {visibleIssues.length ? <ul>{visibleIssues.map((issue, index) => <li key={`${issue.field}-${index}`}>{issue.text}</li>)}</ul>
            : <p className="workspace-ready">{w.ready}</p>}
        </section>}
        {launched && <Stats stats={info.stats} texts={texts} />}
      </aside>
    </div>

    <MediaDialog open={dialog === "image"} onClose={() => setDialog(null)} title={editorTexts.mediaDialog.title} media={media} locale={locale}
      texts={editorTexts} canUpload={canUpload} onUpload={uploadMedia} imageSrc={mediaId => campaignImageSrc(locale, mediaId)}
      onSelect={item => {
        const target = editors.current[tab];
        if (!target) return;
        const node = { type: "editorialImage", attrs: { mediaId: item.id, alt: "", caption: "" } };
        if (insertPosition.current === null) target.chain().focus().insertContent(node).run();
        else target.chain().focus().insertContentAt(insertPosition.current, node).run();
      }} />
    <Dialog open={dialog === "preview"} onClose={() => setDialog(null)} title={texts.previewDialog.title} wide>
      <PreviewPane locale={locale} csrf={csrf} id={id} language={tab} texts={texts} onClose={() => setDialog(null)} />
    </Dialog>
    <Dialog open={dialog === "test"} onClose={() => setDialog(null)} title={texts.testDialog.title}>
      <TestForm locale={locale} csrf={csrf} id={id} language={tab} texts={texts} editorTexts={editorTexts}
        onClose={() => setDialog(null)} onSent={text => { setDialog(null); setNotice({ text, tone: "status" }); }} />
    </Dialog>
    <Dialog open={dialog === "schedule"} onClose={() => setDialog(null)} title={texts.scheduleDialog.title}>
      <ScheduleForm texts={texts} editorTexts={editorTexts} fields={fields} audience={audience} issues={visibleIssues}
        onClose={() => setDialog(null)} onSchedule={async at => {
          setBusy(true);
          const result = await newsletterOperate<{ campaign: Campaign }>(locale, csrf, { action: "schedule", id, revision: revision.current, confirmed: true, at });
          setBusy(false);
          if (result.ok) {
            applyInfo(result.campaign);
            setServerIssues([]);
            setDialog(null);
            setNotice({ text: at ? texts.scheduleDialog.done : texts.scheduleDialog.doneNow, tone: "status" });
            return [];
          }
          if (result.status === 422 && result.fields.length) {
            const found = result.fields.map(issue => serverIssue(issue, texts));
            setServerIssues(found.filter(issue => issue.field !== "scheduled_at"));
            return found;
          }
          setDialog(null);
          setNotice({ text: failureText(result.status), tone: "alert" });
          return [];
        }} />
    </Dialog>
    <ConfirmDialog open={dialog === "cancel"} onClose={() => setDialog(null)} title={w.cancel} texts={editorTexts} danger
      message={<p>{texts.cancelDialog.text}</p>} check={texts.cancelDialog.confirm} confirm={w.cancel}
      onConfirm={() => transition("cancel", texts.notices.cancelled)} />
    {canDelete && <ConfirmDialog open={dialog === "delete"} onClose={() => setDialog(null)} title={w.remove} texts={editorTexts} danger
      message={<p>{texts.deleteDialog.text}</p>} check={texts.deleteDialog.confirm} confirm={w.remove} onConfirm={remove} />}
  </div>;
}

function Stats({ stats, texts }: { stats: CampaignStats; texts: Texts }) {
  const keys: (keyof CampaignStats)[] = ["pending", "sent", "delivered", "failed", "skipped", "cancelled", "bounced", "complained"];
  return <section className="workspace-section">
    <h2>{texts.workspace.stats}</h2>
    <dl className="workspace-facts campaign-stats">{keys.map(key => <div key={key} className="contents">
      <dt>{texts.workspace.statLabels[key]}</dt><dd>{stats[key]}</dd>
    </div>)}</dl>
  </section>;
}

/** The exact email, in a sandbox without scripts, at desktop or mobile width. */
function PreviewPane({ locale, csrf, id, language, texts, onClose }: {
  locale: Locale; csrf: string; id: string; language: Locale; texts: Texts; onClose: () => void;
}) {
  const t = texts.previewDialog, name = useId();
  const [preview, setPreview] = useState<EmailPreview | null>(null), [failed, setFailed] = useState(false);
  const [width, setWidth] = useState<"desktop" | "mobile">("desktop");
  useEffect(() => {
    let active = true;
    void newsletterOperate<{ preview: EmailPreview }>(locale, csrf, { action: "preview", id, language }).then(result => {
      if (!active) return;
      if (result.ok) setPreview(result.preview); else setFailed(true);
    });
    return () => { active = false; };
  }, [csrf, id, language, locale]);
  return <>
    {failed ? <p className="field-error" role="alert">{texts.failure}</p> : !preview ? <p role="status">{t.loading}</p> : <>
      <dl className="workspace-facts">
        <dt>{t.subject}</dt><dd>{preview.subject || "—"}</dd>
        <dt>{t.preheader}</dt><dd>{preview.preheader || "—"}</dd>
      </dl>
      <fieldset className="admin-choice campaign-widths"><legend>{t.width}</legend>
        {(["desktop", "mobile"] as const).map(value => <label key={value}>
          <input type="radio" name={name} checked={width === value} onChange={() => setWidth(value)} />{t[value]}
        </label>)}
      </fieldset>
      <div className={`campaign-preview is-${width}`}>
        {/* Same-origin images load; scripts, forms and pop-ups stay disabled. */}
        <iframe title={t.frame.replace("{language}", texts.languages[language])} srcDoc={preview.html} sandbox="allow-same-origin" />
      </div>
      <details className="campaign-text"><summary>{t.text}</summary><pre>{preview.text}</pre></details>
    </>}
    <div className="admin-dialog-actions"><button className="admin-text-button" type="button" onClick={onClose}>{t.close}</button></div>
  </>;
}

function TestForm({ locale, csrf, id, language, texts, editorTexts, onClose, onSent }: {
  locale: Locale; csrf: string; id: string; language: Locale; texts: Texts; editorTexts: EditorialContent;
  onClose: () => void; onSent: (text: string) => void;
}) {
  const t = texts.testDialog, field = useId();
  const [address, setAddress] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return <form noValidate onSubmit={async event => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("address") as HTMLInputElement;
    if (!address.trim() || !input.validity.valid) { setError(t.invalid); input.focus(); return; }
    setBusy(true); setError("");
    const result = await newsletterOperate(locale, csrf, { action: "test", id, language, address: address.trim() });
    setBusy(false);
    if (result.ok) { onSent(t.sent.replace("{address}", address.trim())); return; }
    setError(result.status === 429 ? t.tooMany : result.code === "campaign_incomplete" ? t.incomplete
      : result.status === 422 ? t.invalid : result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
  }}>
    <p>{t.intro.replace("{language}", texts.languages[language].toLowerCase())}</p>
    <div className="admin-field">
      <label htmlFor={field}>{t.address}</label>
      <input id={field} name="address" type="email" autoComplete="email" maxLength={254} required value={address}
        onChange={event => setAddress(event.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? `${field}-error` : undefined} />
      {error && <p id={`${field}-error`} className="field-error" role="alert">{error}</p>}
    </div>
    <div className="admin-dialog-actions">
      <button className="button admin-primary" type="submit" disabled={busy}>{busy ? t.sending : t.submit}</button>
      <button className="admin-text-button" type="button" onClick={onClose}>{editorTexts.panel.cancel}</button>
    </div>
  </form>;
}

/** Mounted at each opening: the confirmation box always starts unchecked. */
function ScheduleForm({ texts, editorTexts, fields, audience, issues, onClose, onSchedule }: {
  texts: Texts; editorTexts: EditorialContent; fields: Record<Locale, Fields>; audience: Audience; issues: Issue[];
  onClose: () => void; onSchedule: (at: string | null) => Promise<Issue[]>;
}) {
  const t = texts.scheduleDialog, id = useId();
  const [mode, setMode] = useState<"now" | "later">("now"), [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false);
  const [at, setAt] = useState(() => instantToParis(new Date(Math.ceil((Date.now() + 3_600_000) / 900_000) * 900_000)));
  const [errors, setErrors] = useState<Issue[]>([]);
  const enabled = languages.filter(language => fields[language].enabled);
  const count = enabled.reduce((sum, language) => sum + audience[language], 0);
  const blocking = [...issues, ...errors];
  return <form onSubmit={async event => {
    event.preventDefault();
    let value: string | null = null;
    if (mode === "later") {
      const instant = parisToInstant(at);
      if (!instant) { setErrors([{ field: "scheduled_at", text: texts.workspace.issues.scheduledAt }]); return; }
      value = instant.toISOString();
    }
    setBusy(true);
    const found = await onSchedule(value);
    setBusy(false);
    setErrors(found);
  }}>
    <h3>{t.summary}</h3>
    <ul className="campaign-summary">
      {languages.map(language => fields[language].enabled
        ? <li key={language}>{t.recipients.replace("{language}", texts.languages[language]).replace("{count}", String(audience[language]))}</li>
        : audience[language] > 0 && <li key={language} className="workspace-warning">
          {t.excluded.replace("{language}", texts.languages[language]).replace("{count}", String(audience[language]))}</li>)}
    </ul>
    {count === 0 && <p className="workspace-warning">{t.noRecipient}</p>}
    {blocking.length > 0 && <div className="workspace-checklist is-blocking" role="alert">
      <p>{t.blocked}</p><ul>{blocking.map((issue, index) => <li key={`${issue.field}-${index}`}>{issue.text}</li>)}</ul>
    </div>}
    <fieldset className="admin-choice"><legend className="visually-hidden">{t.title}</legend>
      <label><input type="radio" name={`${id}-mode`} checked={mode === "now"} onChange={() => setMode("now")} />{t.now}</label>
      <label><input type="radio" name={`${id}-mode`} checked={mode === "later"} onChange={() => setMode("later")} />{t.later}</label>
    </fieldset>
    {mode === "later" && <div className="admin-field">
      <label htmlFor={`${id}-at`}>{t.at}</label>
      <input id={`${id}-at`} type="datetime-local" value={at} step={300} required onChange={event => setAt(event.target.value)} />
    </div>}
    <label className="editorial-check"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
      {t.confirm.replace("{count}", String(count))}</label>
    <div className="admin-dialog-actions">
      <button className="button admin-primary" type="submit" disabled={busy || !confirmed || issues.length > 0}>
        {busy ? t.scheduling : mode === "now" ? t.submitNow : t.submit}</button>
      <button className="admin-text-button" type="button" onClick={onClose}>{editorTexts.panel.cancel}</button>
    </div>
  </form>;
}
