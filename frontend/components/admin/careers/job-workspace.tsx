"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { careersFr, type CareersContent } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import type { EditorialContent } from "@/content/editorial-fr";
import { emptyJob, jobLabels, jobSections, type JobBlock, type JobLabel, type JobOffer, type JobSection } from "@/lib/careers-types";
import { blocksToDoc, docToBlocks, slugFromTitle } from "@/lib/editorial-document";
import type { Locale } from "@/lib/locales";
import { BlockHandle } from "../editor/block-handle";
import { ConfirmDialog, LinkDialog } from "../editor/dialogs";
import { editorExtensions } from "../editor/extensions";
import type { FieldIssue } from "../editor/operations";
import { EditorToolbar } from "../editor/toolbar";
import { FieldRow, describedBy } from "../editor/settings-panel";
import { useAutosave } from "../editor/use-autosave";
import { offerOperation } from "./operations";
import { AdminIcon } from "../shell/admin-icon";

type Texts = CareersContent["admin"];
type Action = "publish" | "close" | "archive" | "restore" | "delete";

/** Keep existing custom values intact while offering the standard localized choices. */
function ContractField({ value, onChange, readOnly, texts: t, editorTexts, invalid, language }: {
  value: string; onChange: (value: string) => void; readOnly: boolean; texts: Texts; editorTexts: EditorialContent; invalid: boolean;
  language: Locale;
}) {
  const options = Object.values((language === "fr" ? careersFr : careersEn).admin.contracts);
  const [other, setOther] = useState(() => !!value && !options.includes(value));
  const error = invalid ? t.invalid : undefined;
  return <div className="job-contract-field">
    <FieldRow id="job-contract" label={t.fields.contract} required texts={editorTexts} error={error}>
      <select id="job-contract" lang={language} value={other ? "other" : value} disabled={readOnly} aria-required="true" aria-invalid={invalid || undefined}
        aria-describedby={describedBy("job-contract", false, error)} onChange={event => {
          const selected = event.target.value; setOther(selected === "other"); onChange(selected === "other" ? "" : selected);
        }}>
        <option value="">{t.chooseContract}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}
        <option value="other">{t.otherContract}</option>
      </select>
    </FieldRow>
    {other && <FieldRow id="job-contract-custom" label={t.customContract} required texts={editorTexts}>
      <input id="job-contract-custom" lang={language} value={value} maxLength={180} readOnly={readOnly} aria-required="true"
        aria-invalid={invalid || undefined} aria-describedby={describedBy("job-contract", false, error)} onChange={event => onChange(event.target.value)} />
    </FieldRow>}
  </div>;
}

function RichField({ initial, label, readOnly, locale, texts, onChange, onBlur, invalid }: {
  initial: JobBlock[]; label: string; readOnly: boolean; locale: Locale; texts: EditorialContent;
  onChange: (blocks: JobBlock[]) => void; onBlur: () => void; invalid: boolean;
}) {
  const id = useId(), [link, setLink] = useState(false);
  const mediaIds = useRef(new Set<string>()), onFiles = useRef(() => {});
  // The options are handed to Tiptap; refs are only read by its later event handlers.
  // eslint-disable-next-line react-hooks/refs
  const extensions = useMemo(() => editorExtensions({ locale, texts, placeholder: label, mediaIds, onFiles, allowImages: false }), [locale, texts, label]);
  const editor = useEditor({
    extensions, immediatelyRender: false, content: blocksToDoc(initial), editable: !readOnly,
    editorProps: { attributes: { class: "article-body editor-content", role: "textbox", "aria-multiline": "true", "aria-required": "true", "aria-label": label, lang: locale },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !readOnly) { event.preventDefault(); setLink(true); return true; }
        return false;
      } },
    onUpdate: ({ editor: current }) => onChange(docToBlocks(current.getJSON()).filter((block): block is JobBlock => block.type !== "image")),
    onBlur,
  }, [extensions]);
  useEffect(() => { editor?.setEditable(!readOnly); }, [editor, readOnly]);
  useEffect(() => { editor?.view.dom.setAttribute("aria-invalid", String(invalid)); }, [editor, invalid]);
  return <section className="job-editor-section" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{label}<span aria-hidden="true" className="field-required"> *</span><span className="visually-hidden"> ({texts.panel.required})</span></h2>
    {editor ? <>
      {!readOnly && <EditorToolbar editor={editor} texts={texts} controls={`${id}-editor`} onLink={() => setLink(true)} />}
      <div className="editor-frame" id={`${id}-editor`}>{!readOnly && <BlockHandle editor={editor} texts={texts} />}<EditorContent editor={editor} /></div>
      <LinkDialog editor={editor} texts={texts} open={link} onClose={() => setLink(false)} />
    </> : <div className="editor-frame editor-loading" aria-busy="true" />}
  </section>;
}

export function JobWorkspace({ initial, language: initialLanguage, locale, csrf, texts: t, editorTexts, canDelete }: {
  initial: JobOffer; language: Locale; locale: Locale; csrf: string; texts: Texts; editorTexts: EditorialContent; canDelete: boolean;
}) {
  const [info, setInfo] = useState(initial), [language, setLanguage] = useState(initialLanguage);
  const [draft, setDraft] = useState(() => initial.versions.find(v => v.locale === initialLanguage)?.draft ?? emptyJob());
  const [dialog, setDialog] = useState<Action | null>(null), [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [issues, setIssues] = useState<FieldIssue[]>([]), [busy, setBusy] = useState(false);
  const infoRef = useRef(info), draftRef = useRef(draft), languageRef = useRef(language);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent | KeyboardEvent) => {
      const details = menu.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false; details.querySelector("summary")?.focus();
      } else if (!details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener("click", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);
  const archived = info.archived_at !== null, current = info.versions.find(v => v.locale === language);
  const statusOf = (lang: Locale) => archived ? "archived" : info.closed_at ? "closed" : info.versions.find(v => v.locale === lang)?.status ?? "draft";
  const apply = useCallback((offer: JobOffer) => { infoRef.current = offer; setInfo(offer); }, []);
  const serialize = useCallback(() => JSON.stringify({ language: languageRef.current, draft: draftRef.current }), []);
  const persist = useCallback(async (json: string) => {
    const data = JSON.parse(json);
    const result = await offerOperation<{ offer: JobOffer }>(locale, csrf, { action: "save", id: initial.id, revision: infoRef.current.revision, ...data });
    if (result.ok) apply(result.offer);
    else if (result.status === 422) setIssues(result.fields);
    return result;
  }, [apply, csrf, initial.id, locale]);
  const autosave = useAutosave({ serialize, persist, enabled: !archived, leaveMessage: editorTexts.editor.leaveConfirm });
  const resetAutosave = autosave.reset;
  useEffect(() => { resetAutosave(serialize()); }, [resetAutosave, serialize]);
  const failed = ["conflict", "session", "archived", "tooLarge"].includes(autosave.state.kind);
  const issueFor = (field: string) => issues.some(issue => issue.field === field || issue.field.startsWith(`${field}.`) || issue.field === `draft.${field}` || issue.field.startsWith(`draft.${field}.`));
  const change = (field: JobLabel | JobSection, value: string | JobBlock[]) => {
    let next = { ...draftRef.current, [field]: value };
    if (field === "title" && (!next.slug || next.slug === slugFromTitle(draftRef.current.title))) next = { ...next, slug: slugFromTitle(value as string) };
    draftRef.current = next; setDraft(next);
    setIssues(current => current.filter(issue => !issue.field.startsWith(field) && !issue.field.startsWith(`draft.${field}`)));
    autosave.markDirty();
  };
  const flush = async () => {
    if (archived || await autosave.flush()) return true;
    setNotice({ text: editorTexts.saveState.error, error: true }); return false;
  };
  const switchLanguage = async (value: Locale) => {
    if (value === language || busy || !(await flush())) return;
    const next = infoRef.current.versions.find(v => v.locale === value)?.draft ?? emptyJob();
    languageRef.current = value; draftRef.current = next;
    setLanguage(value); setDraft(next); setIssues([]); setNotice(null); autosave.reset(serialize());
  };
  const act = async (action: Action) => {
    if (!(await flush())) { setDialog(null); return; }
    setBusy(true);
    const result = await offerOperation<{ offer: JobOffer }>(locale, csrf, { action, id: initial.id, language,
      revision: infoRef.current.revision, ...(action === "publish" ? { approved: true } : { confirmed: true }) });
    setBusy(false); setDialog(null);
    if (!result.ok) {
      setIssues(result.fields);
      setNotice({ text: result.code === "slug_taken" ? t.slugTaken : result.status === 422 ? t.incomplete : result.status === 409 ? t.conflict : result.status === 401 || result.status === 403 ? t.forbidden : t.failure, error: true });
      return;
    }
    if (action === "delete") { autosave.leave(`/${locale}/admin/offers?notice=deleted`); return; }
    apply(result.offer); setIssues([]);
    setNotice({ text: ({ publish: t.published, close: t.closed, archive: t.archived, restore: t.restored })[action], error: false });
  };
  const open = async (action: Action) => { if (await flush()) setDialog(action); };
  const stateText = autosave.state.kind === "saved" ? editorTexts.saveState.saved
    : autosave.state.kind === "dirty" ? editorTexts.saveState.dirty : autosave.state.kind === "saving" ? editorTexts.saveState.saving
    : autosave.state.kind === "conflict" ? t.conflict : editorTexts.saveState.error;
  const titles = { publish: t.publish, close: t.close, archive: t.archive, restore: t.restore, delete: t.delete };
  return <div className="workspace job-workspace">
    <div className="workspace-bar" role="region" aria-label={t.edit}>
      <a className="admin-back" href={`/${locale}/admin/offers`}><AdminIcon name="arrowLeft" />{t.back}</a>
      <nav className="workspace-languages" aria-label={t.language}>{(["fr", "en"] as const).map(lang => <button key={lang} type="button"
        aria-current={lang === language ? "true" : undefined} disabled={busy} onClick={() => void switchLanguage(lang)}>
        {t.languages[lang]} <span className={`status-chip status-${statusOf(lang)}`}>{t.statuses[statusOf(lang)]}</span>
      </button>)}</nav>
      <p className={`workspace-save save-${autosave.state.kind}`} role="status" aria-live="polite">{!archived && stateText}</p>
      <div className="workspace-actions">
        {!archived && <button type="button" className="button admin-secondary" disabled={busy || failed} onClick={async () => { if (await flush()) setNotice({ text: t.saved, error: false }); }}>{t.save}</button>}
        {current && <a className="button admin-secondary" href={`/${locale}/admin/offers/${initial.id}/preview?language=${language}`}>{t.preview}</a>}
        {!archived && <button type="button" className="button admin-primary" disabled={busy || failed} onClick={() => void open("publish")}>{t.publish}</button>}
        <details className="workspace-more" ref={menu}>
          <summary>{editorTexts.editor.moreActions}</summary>
          <div className="workspace-menu" onClick={event => { if ((event.target as Element).closest("button") && menu.current) menu.current.open = false; }}>
            {!archived && <>
              {!info.closed_at && info.versions.some(v => v.published_at) && <button type="button" disabled={busy} onClick={() => void open("close")}>{t.close}</button>}
              <button type="button" disabled={busy} onClick={() => void open("archive")}>{t.archive}</button>
            </>}
            {archived && <button type="button" disabled={busy} onClick={() => void act("restore")}>{t.restore}</button>}
            {archived && canDelete && <button type="button" className="danger" disabled={busy} onClick={() => setDialog("delete")}>{t.delete}</button>}
          </div>
        </details>
      </div>
    </div>
    {notice && <p className="admin-notice" role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    {failed && <div className="workspace-banner is-alert" role="alert"><p>{autosave.state.kind === "conflict" ? t.conflict : editorTexts.saveState[autosave.state.kind as "session" | "archived" | "tooLarge"]}</p>
      <button type="button" className="admin-text-button" onClick={() => { if (!autosave.pending() || window.confirm(editorTexts.editor.leaveConfirm)) autosave.leave(location.href); }}>{editorTexts.editor.reloadLatest}</button>
    </div>}
    {(archived || info.closed_at) && <p className="workspace-banner">{archived ? t.archivedHint : t.closedHint}</p>}
    <p className="admin-hint">{t.saveHint}</p>
    <p className="admin-hint">{t.requiredHint}</p>
    <div className="workspace-main" lang={locale}>
      <div className="job-form-fields">{jobLabels.map(field => field === "contract" ? <ContractField key={`${language}-contract`} value={draft.contract}
        onChange={value => change("contract", value)} readOnly={archived} texts={t} editorTexts={editorTexts} invalid={issueFor(field)} language={language} />
        : <FieldRow key={field} id={`job-${field}`} label={t.fields[field]} required texts={editorTexts}
          hint={field === "slug" ? t.slugHint : undefined} error={issueFor(field) ? t.invalid : undefined}>
        <input id={`job-${field}`} lang={language} value={draft[field]} readOnly={archived} maxLength={field === "slug" ? 100 : 180}
          onChange={event => change(field, event.target.value)} aria-required="true" aria-invalid={issueFor(field) || undefined}
          aria-describedby={describedBy(`job-${field}`, field === "slug", issueFor(field) ? t.invalid : undefined)} />
      </FieldRow>)}</div>
      {jobSections.map(field => <div className="job-editor-field" key={`${language}-${field}`}>
        <RichField initial={draft[field]} label={t.fields[field]} readOnly={archived} locale={language} texts={editorTexts}
          invalid={issueFor(field)} onChange={blocks => change(field, blocks)} onBlur={() => void autosave.flush()} />
        {issueFor(field) && <p className="field-error">{t.required}</p>}
      </div>)}
    </div>
    {dialog && <ConfirmDialog open onClose={() => setDialog(null)} title={titles[dialog]} texts={editorTexts}
      message={dialog === "close" ? <p>{t.closeText}</p> : dialog === "archive" ? <p>{t.archiveText}</p> : dialog === "delete" ? <p>{t.deleteText}</p> : undefined}
      check={dialog === "publish" ? t.approve : t.confirm} confirm={titles[dialog]} danger={dialog !== "publish"} onConfirm={() => act(dialog)} />}
  </div>;
}
