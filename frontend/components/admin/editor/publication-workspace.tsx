"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { EditorialContent } from "@/content/editorial-fr";
import { blocksToDoc, docToBlocks, publicationIssues, slugFromTitle, type Issue } from "@/lib/editorial-document";
import { emptyDraft, type EditorialAuthor, type EditorialBlock, type EditorialCategory, type EditorialDraft, type EditorialMedia, type PublicationInfo } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { BlockHandle } from "./block-handle";
import { ConfirmDialog, Dialog, LinkDialog, MediaDialog, ReferenceDialog } from "./dialogs";
import { editorExtensions } from "./extensions";
import { operate, uploadImage, type FieldIssue } from "./operations";
import { SettingsPanel, type Meta } from "./settings-panel";
import { EditorToolbar } from "./toolbar";
import { useAutosave, type SaveState } from "./use-autosave";
import { AdminIcon } from "../shell/admin-icon";

type Props = {
  locale: Locale; language: Locale; csrf: string; initial: PublicationInfo; texts: EditorialContent;
  authors: EditorialAuthor[]; categories: EditorialCategory[]; media: EditorialMedia[]; canUpload: boolean; canDelete: boolean;
};
type DialogName = "link" | "image" | "cover" | "author" | "category" | "publish" | "withdraw" | "archive" | "delete" | null;
type Notice = { text: string; tone: "status" | "alert" } | null;
const metaKeys = ["title", "slug", "description", "author_id", "category_id", "cover_media_id", "cover_alt", "seo_title", "seo_description"] as const;
const metaOf = (draft: EditorialDraft): Meta => Object.fromEntries(metaKeys.map(key => [key, draft[key]])) as Meta;

/** Message of a field issue; block issues name the block number. */
function issueMessage(issue: Issue | FieldIssue, texts: EditorialContent) {
  const errors = texts.fieldErrors as Record<string, string>;
  const block = /^blocks\.(\d+)(?:\.(alt|media_id))?$/.exec(issue.field);
  if (block) return errors.block.replace("{number}", String(Number(block[1]) + 1))
    .replace("{message}", block[2] === "alt" ? errors.blockAlt : block[2] === "media_id" ? errors.blockImage : (errors[issue.code] ?? errors.invalid).replace(/\.$/, "").toLowerCase());
  return errors[issue.code] ?? errors.invalid;
}
const fieldLabel = (field: string, texts: EditorialContent) => ({
  title: texts.titleField, slug: texts.slug, description: texts.description, author_id: texts.author, category_id: texts.category,
  cover_media_id: texts.cover, cover_alt: texts.coverAlt, blocks: texts.blocks, seo_title: texts.seoTitle, seo_description: texts.seoDescription,
} as Record<string, string>)[field];

export function PublicationWorkspace({ locale, language, csrf, initial, texts, canUpload, canDelete, ...lists }: Props) {
  const id = initial.id, editorId = useId(), hintId = useId();
  const startTranslation = initial.translations.find(item => item.locale === language);
  const startDraft = startTranslation?.draft ?? emptyDraft;
  const [info, setInfo] = useState(initial);
  const [meta, setMeta] = useState<Meta>(() => metaOf(startDraft));
  const [authors, setAuthors] = useState(lists.authors), [categories, setCategories] = useState(lists.categories), [media, setMedia] = useState(lists.media);
  const [linked, setLinked] = useState(() => ({
    slug: !startTranslation?.published_slug && (!startDraft.slug || startDraft.slug === slugFromTitle(startDraft.title)),
    seo: (!startDraft.seo_title || startDraft.seo_title === startDraft.title) && (!startDraft.seo_description || startDraft.seo_description === startDraft.description),
  }));
  const [dialog, setDialog] = useState<DialogName>(null), [notice, setNotice] = useState<Notice>(null);
  const [serverIssues, setServerIssues] = useState<FieldIssue[]>([]), [showErrors, setShowErrors] = useState(false);
  const [version, setVersion] = useState(0), [busy, setBusy] = useState(false);
  const translation = info.translations.find(item => item.locale === language), archived = !!info.archived_at;
  const revision = useRef(startTranslation?.revision ?? 0), metaRef = useRef(meta), editorRef = useRef<Editor | null>(null);
  const mediaIds = useRef(new Set(lists.media.map(item => item.id)));
  const [startBlocks] = useState<EditorialBlock[]>(startDraft.blocks);
  const insertPosition = useRef<number | null>(null), menu = useRef<HTMLDetailsElement>(null);

  const draftOf = useCallback((editor: Editor | null): EditorialDraft => ({
    ...metaRef.current, blocks: editor ? docToBlocks(editor.getJSON()) : startBlocks,
  }), [startBlocks]);
  const serialize = useCallback(() => JSON.stringify(draftOf(editorRef.current)), [draftOf]);
  const applyInfo = useCallback((next: PublicationInfo) => {
    setInfo(next);
    revision.current = next.translations.find(item => item.locale === language)?.revision ?? 0;
  }, [language]);
  const persist = useCallback(async (json: string) => {
    const result = await operate<{ publication: PublicationInfo }>(locale, csrf, { action: "save", id, language, revision: revision.current, draft: JSON.parse(json) });
    if (result.ok) applyInfo(result.publication);
    else if (result.status === 422) setServerIssues(result.fields);
    return result;
  }, [applyInfo, csrf, id, language, locale]);
  const autosave = useAutosave({ serialize, persist, enabled: !archived, leaveMessage: texts.editor.leaveConfirm });

  const uploadMedia = useCallback(async (file: File) => {
    const result = await uploadImage<{ media: EditorialMedia }>(locale, csrf, file);
    if (!result.ok) return null;
    mediaIds.current.add(result.media.id);
    setMedia(current => [result.media, ...current]);
    return result.media;
  }, [csrf, locale]);
  const insertImage = useCallback((item: EditorialMedia, position: number | null) => {
    const editor = editorRef.current;
    if (!editor) return;
    const node = { type: "editorialImage", attrs: { mediaId: item.id, alt: "", caption: "" } };
    if (position === null) editor.chain().focus().insertContent(node).run();
    else editor.chain().focus().insertContentAt(position, node).run();
  }, []);
  const onFiles = useCallback(async (files: File[], position: number | null) => {
    if (!canUpload) { setNotice({ text: texts.mediaDialog.noPermission, tone: "alert" }); return; }
    setNotice({ text: texts.mediaDialog.uploading, tone: "status" });
    for (const file of files) {
      const created = await uploadMedia(file);
      if (!created) { setNotice({ text: texts.mediaDialog.uploadFailed, tone: "alert" }); return; }
      insertImage(created, position);
    }
    setNotice(null);
  }, [canUpload, insertImage, texts, uploadMedia]);
  const onFilesRef = useRef(onFiles);
  useEffect(() => { onFilesRef.current = onFiles; }, [onFiles]);

  // The refs are handed to the editor, not read here: node views and file events read them later.
  // eslint-disable-next-line react-hooks/refs
  const extensions = useMemo(() => editorExtensions({
    locale, texts, mediaIds, placeholder: texts.editor.placeholder, onFiles: onFilesRef,
  }), [locale, texts]);
  const editor = useEditor({
    extensions, content: blocksToDoc(startDraft.blocks), editable: !initial.archived_at, immediatelyRender: false,
    editorProps: {
      attributes: { id: editorId, class: "article-body editor-content", role: "textbox", "aria-multiline": "true",
        "aria-label": texts.editor.content, "aria-describedby": hintId },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
          event.preventDefault();
          setDialog("link");
          return true;
        }
        return false;
      },
    },
    onCreate: ({ editor: created }) => {
      editorRef.current = created;
      // The converted document is the baseline: opening an article never saves it by itself.
      autosave.reset(JSON.stringify(draftOf(created)));
    },
    onUpdate: () => { setVersion(value => value + 1); autosave.markDirty(); },
    onBlur: () => void autosave.flush(),
  }, [extensions]);

  useEffect(() => { metaRef.current = meta; autosave.markDirty(); }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { editor?.setEditable(!archived); }, [archived, editor]);
  useEffect(() => {
    // The actions menu closes with Escape, returning the focus to its button, or with a click outside.
    const close = (event: MouseEvent | KeyboardEvent) => {
      const details = menu.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false;
        details.querySelector("summary")?.focus();
      } else if (!details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);

  const setField = (name: keyof Meta, value: string | null) => {
    if (name === "slug") setLinked(current => ({ ...current, slug: false }));
    if (name === "seo_title" || name === "seo_description") setLinked(current => ({ ...current, seo: false }));
    setMeta(current => {
      const next = { ...current, [name]: value } as Meta;
      if (name === "title" && linked.slug) next.slug = slugFromTitle(value ?? "");
      if (name === "title" && linked.seo) next.seo_title = (value ?? "").slice(0, 120);
      if (name === "description" && linked.seo) next.seo_description = (value ?? "").slice(0, 320);
      return next;
    });
  };
  const relink = (name: "slug" | "seo") => {
    setLinked(current => ({ ...current, [name]: true }));
    setMeta(current => name === "slug" ? { ...current, slug: slugFromTitle(current.title) }
      : { ...current, seo_title: current.title.slice(0, 120), seo_description: current.description.slice(0, 320) });
  };

  // Publication checks follow every change; field errors are shown after a publication attempt.
  const category = categories.find(item => item.id === meta.category_id);
  const issues = useMemo(() => publicationIssues({ ...meta, blocks: editor && version >= 0 ? docToBlocks(editor.getJSON()) : startBlocks }, {
    media: new Set(media.map(item => item.id)),
    categoryTranslated: !category || (language === "fr" ? !!category.name_fr && !!category.slug_fr : !!category.name_en && !!category.slug_en),
  }), [meta, media, category, language, version, editor, startBlocks]);
  const visible = [...serverIssues, ...(showErrors ? issues : [])];
  const errors = Object.fromEntries(visible.filter(issue => !issue.field.startsWith("blocks."))
    .map(issue => [issue.field, issueMessage(issue, texts)]));

  const run = async <T,>(body: Record<string, unknown>, done: (result: T) => void) => {
    setBusy(true);
    const result = await operate<T>(locale, csrf, { id, language, ...body });
    setBusy(false);
    if (result.ok) { done(result); return true; }
    if (result.status === 409 && result.code === "slug_taken") setServerIssues(result.fields);
    else if (result.status === 422 && result.fields.length) { setServerIssues(result.fields); setShowErrors(true); }
    else if (result.status === 409) autosave.setState({ kind: "conflict" });
    setNotice({ text: result.status === 403 || result.status === 401 ? texts.forbidden : result.status === 409 && result.code !== "slug_taken" ? texts.conflict
      : result.status === 422 || result.code === "slug_taken" ? texts.invalid : texts.failure, tone: "alert" });
    return false;
  };
  const publish = async (featured: boolean) => {
    setShowErrors(true);
    if (issues.length) return;
    if (!(await autosave.flush())) { setNotice({ text: texts.saveState.error, tone: "alert" }); return; }
    setServerIssues([]);
    await run<{ publication: PublicationInfo }>({ action: "publish", revision: revision.current, approved: true, featured }, result => {
      applyInfo(result.publication);
      setDialog(null); setShowErrors(false);
      setNotice({ text: texts.publishedNotice, tone: "status" });
    });
  };
  const simple = async (action: string, extra: Record<string, unknown>, message: string) => {
    if (!archived && !(await autosave.flush())) { setNotice({ text: texts.saveState.error, tone: "alert" }); return; }
    await run<{ publication: PublicationInfo }>({ action, revision: revision.current, ...extra }, result => {
      applyInfo(result.publication);
      setDialog(null);
      setNotice({ text: message, tone: "status" });
      if (action === "restore") autosave.reset(serialize());
    });
  };
  // Explicit save from the action bar or Ctrl+S; the indicator reports failures, automatic saving goes on.
  const savingStopped = ["conflict", "archived", "tooLarge", "session"].includes(autosave.state.kind);
  const saveNow = async () => {
    if (archived || savingStopped) return;
    if (await autosave.flush()) setNotice({ text: texts.saved, tone: "status" });
  };
  const saveRef = useRef(saveNow);
  useEffect(() => { saveRef.current = saveNow; });
  useEffect(() => {
    // Ctrl+S (Cmd+S) saves the draft instead of saving the web page.
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      void saveRef.current();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const resolveConflict = async () => {
    if (!window.confirm(texts.editor.confirmOverwrite)) return;
    const result = await operate<{ publication: PublicationInfo }>(locale, csrf, { action: "read", id });
    if (!result.ok) { setNotice({ text: texts.failure, tone: "alert" }); return; }
    applyInfo(result.publication);
    if (result.publication.archived_at) { autosave.setState({ kind: "archived" }); return; }
    autosave.setState({ kind: "dirty" });
    await autosave.flush();
  };
  useEffect(() => {
    // The API reports an archived publication while saving: show its current state.
    if (autosave.state.kind !== "archived" || archived) return;
    void operate<{ publication: PublicationInfo }>(locale, csrf, { action: "read", id }).then(result => { if (result.ok) applyInfo(result.publication); });
  }, [autosave.state.kind, archived, applyInfo, csrf, id, locale]);

  const statusOf = (lang: Locale) => {
    const item = info.translations.find(entry => entry.locale === lang);
    return item ? item.status : "missing";
  };
  const savedLabel = saveLabel(autosave.state, texts, locale);
  const checklist = <div className="workspace-checklist">
    <h3>{texts.panel.checklist}</h3>
    {issues.length ? <ul>{issues.map((issue, index) => <li key={`${issue.field}-${index}`}>
      <a href={`#${issue.field.startsWith("blocks") ? editorId : `field-${issue.field}`}`} onClick={event => {
        event.preventDefault();
        if (issue.field.startsWith("blocks")) editor?.commands.focus(); else document.getElementById(`field-${issue.field}`)?.focus();
      }}>{issue.field.startsWith("blocks.") ? issueMessage(issue, texts) : `${fieldLabel(issue.field, texts)} : ${issueMessage(issue, texts)}`}</a>
    </li>)}</ul> : <p className="workspace-ready">{texts.panel.ready}</p>}
  </div>;
  const previewHref = `/${locale}/admin/publications/${id}/preview?language=${language}`;

  return <div className="workspace">
    <div className="workspace-bar" role="region" aria-label={texts.editor.workspace}>
      <a className="admin-back" href={`/${locale}/admin/publications`}><AdminIcon name="arrowLeft" />{texts.back}</a>
      <nav className="workspace-languages" aria-label={texts.contentLanguage}>{(["fr", "en"] as const).map(lang =>
        <a key={lang} href={`?language=${lang}`} aria-current={lang === language ? "page" : undefined}>
          {lang === "fr" ? texts.french : texts.english} <span className={`status-chip status-${statusOf(lang)}`}>{texts.statuses[statusOf(lang)]}</span>
        </a>)}</nav>
      <p className={`workspace-save save-${autosave.state.kind}`} role="status" aria-live="polite">{savedLabel}</p>
      <div className="workspace-actions">
        {!archived && <button type="button" className="button admin-secondary" disabled={busy || !translation || savingStopped}
          aria-keyshortcuts="Control+S Meta+S" onClick={() => void saveNow()}>{texts.save}</button>}
        {translation && translation.revision > 0 && <a className="button admin-secondary" href={previewHref}>{texts.editor.previewAction}</a>}
        {!archived && <button type="button" className="button admin-primary" disabled={busy || !translation} onClick={() => { setShowErrors(true); setDialog("publish"); }}>{texts.editor.publishAction}</button>}
        <details className="workspace-more" ref={menu}>
          <summary>{texts.editor.moreActions}</summary>
          {/* Choosing an action closes the menu. */}
          <div className="workspace-menu" onClick={event => { if ((event.target as Element).closest("button") && menu.current) menu.current.open = false; }}>
            {translation?.published_slug && !archived && <>
              <button type="button" onClick={() => void simple("feature", { featured: !translation.featured }, texts.manage.featuredNotice)}>
                {translation.featured ? texts.manage.unfeature : texts.manage.feature}</button>
              <button type="button" onClick={() => setDialog("withdraw")}>{texts.withdraw}</button>
            </>}
            {archived ? <>
              <button type="button" onClick={() => void simple("restore", {}, texts.manage.restoredNotice)}>{texts.manage.restore}</button>
              {/* Permanent deletion is reserved to administrators. */}
              {canDelete && <button type="button" className="danger" onClick={() => setDialog("delete")}>{texts.manage.remove}</button>}
            </> : <button type="button" onClick={() => setDialog("archive")}>{texts.manage.archive}</button>}
          </div>
        </details>
      </div>
    </div>
    {notice && <p className="admin-notice" role={notice.tone}>{notice.text}</p>}
    {archived && <div className="workspace-banner" role="status"><p>{texts.editor.archivedBanner}</p>
      <button type="button" className="button admin-primary" onClick={() => void simple("restore", {}, texts.manage.restoredNotice)}>{texts.manage.restore}</button></div>}
    {autosave.state.kind === "conflict" && <div className="workspace-banner is-alert" role="alert">
      <h2>{texts.editor.conflictTitle}</h2><p>{texts.editor.conflictText}</p>
      <div className="admin-inline">
        <button type="button" className="button admin-primary" onClick={() => autosave.leave(location.href)}>{texts.editor.reloadLatest}</button>
        <button type="button" className="admin-text-button" onClick={() => void resolveConflict()}>{texts.editor.keepMine}</button>
      </div>
    </div>}
    {autosave.state.kind === "session" && <p className="admin-notice" role="alert"><a href={`/${locale}/admin/login`}>{texts.saveState.session}</a></p>}
    <div className="workspace-grid">
      <div className="workspace-main" lang={language}>
        <label className="visually-hidden" htmlFor="field-title">{texts.titleField}</label>
        <textarea id="field-title" className="workspace-title" rows={1} placeholder={texts.editor.titlePlaceholder} maxLength={180}
          value={meta.title} readOnly={archived} onChange={event => setField("title", event.target.value.replace(/\n/g, " "))}
          aria-invalid={!!errors.title || undefined} aria-describedby={errors.title ? "field-title-error" : undefined} />
        {errors.title && <p id="field-title-error" className="field-error">{errors.title}</p>}
        <label className="visually-hidden" htmlFor="field-description">{texts.description}</label>
        <textarea id="field-description" className="workspace-lead" rows={2} placeholder={texts.editor.descriptionPlaceholder} maxLength={400}
          value={meta.description} readOnly={archived} onChange={event => setField("description", event.target.value)}
          aria-invalid={!!errors.description || undefined} aria-describedby={errors.description ? "field-description-error" : undefined} />
        {errors.description && <p id="field-description-error" className="field-error">{errors.description}</p>}
        {editor ? <>
          <EditorToolbar editor={editor} texts={texts} controls={editorId} onLink={() => setDialog("link")}
            onImage={() => { insertPosition.current = editor.state.selection.to; setDialog("image"); }} />
          <p id={hintId} className="admin-hint workspace-shortcuts">{texts.toolbar.shortcuts}</p>
          <div className="editor-frame">
            <BlockHandle editor={editor} texts={texts} />
            <EditorContent editor={editor} />
          </div>
          <LinkDialog editor={editor} open={dialog === "link"} onClose={() => setDialog(null)} texts={texts} />
        </> : <div className="editor-frame editor-loading" aria-busy="true" />}
      </div>
      <SettingsPanel texts={texts} locale={locale} language={language} meta={meta} readOnly={archived} status={statusOf(language)}
        setField={setField} linked={linked} relink={relink} errors={errors} authors={authors} categories={categories} media={media}
        publishedSlug={translation?.published_slug ?? null} publishedAt={translation?.published_at ?? null}
        redirects={info.redirects.filter(item => item.locale === language).map(item => item.slug)}
        savedAt={translation ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(translation.updated_at)) : null}
        onNewAuthor={() => setDialog("author")} onNewCategory={() => setDialog("category")} onChooseCover={() => setDialog("cover")} checklist={checklist} />
    </div>

    <MediaDialog open={dialog === "image"} onClose={() => setDialog(null)} title={texts.mediaDialog.title} media={media} locale={locale}
      texts={texts} canUpload={canUpload} onUpload={uploadMedia} onSelect={item => insertImage(item, insertPosition.current)} />
    <MediaDialog open={dialog === "cover"} onClose={() => setDialog(null)} title={texts.mediaDialog.coverTitle} media={media} locale={locale}
      texts={texts} canUpload={canUpload} onUpload={uploadMedia} onSelect={item => setField("cover_media_id", item.id)} />
    <ReferenceDialog kind="author" open={dialog === "author"} onClose={() => setDialog(null)} texts={texts} onCreate={async values => {
      const result = await operate<{ author: EditorialAuthor }>(locale, csrf, { action: "author", ...values });
      if (!result.ok) return result;
      setAuthors(current => [...current, result.author]);
      setField("author_id", result.author.id);
      return { ok: true, record: result.author };
    }} />
    <ReferenceDialog kind="category" open={dialog === "category"} onClose={() => setDialog(null)} texts={texts} onCreate={async values => {
      const result = await operate<{ category: EditorialCategory }>(locale, csrf, { action: "category", ...values });
      if (!result.ok) return result;
      setCategories(current => [...current, result.category]);
      setField("category_id", result.category.id);
      return { ok: true, record: result.category };
    }} />
    <PublishDialog open={dialog === "publish"} onClose={() => setDialog(null)} texts={texts} issues={issues} busy={busy}
      featured={translation?.featured ?? false} onPublish={publish} describe={issue => issue.field.startsWith("blocks.")
        ? issueMessage(issue, texts) : `${fieldLabel(issue.field, texts)} : ${issueMessage(issue, texts)}`} />
    <ConfirmDialog open={dialog === "withdraw"} onClose={() => setDialog(null)} title={texts.withdraw} texts={texts}
      check={texts.confirmWithdraw} confirm={texts.withdraw} danger onConfirm={() => simple("withdraw", { confirmed: true }, texts.manage.withdrawNotice)} />
    <ConfirmDialog open={dialog === "archive"} onClose={() => setDialog(null)} title={texts.manage.archive} texts={texts}
      message={<p>{texts.manage.archiveConfirm}</p>} confirm={texts.manage.archive} onConfirm={() => simple("archive", {}, texts.manage.archivedNotice)} />
    {canDelete && <ConfirmDialog open={dialog === "delete"} onClose={() => setDialog(null)} title={texts.manage.remove} texts={texts} danger
      message={<p>{texts.manage.removeSummary.replace("{languages}", String(info.translations.length)).replace("{redirects}", String(info.redirects.length))}</p>}
      check={texts.manage.removeConfirm} confirm={texts.manage.remove} onConfirm={async () => {
        await run({ action: "delete", confirmed: true }, () => autosave.leave(`/${locale}/admin/publications?notice=deleted`));
      }} />}
  </div>;
}

function saveLabel(state: SaveState, texts: EditorialContent, locale: Locale) {
  const s = texts.saveState;
  switch (state.kind) {
    case "saved": return state.at ? s.savedAt.replace("{time}", new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: "Europe/Paris" }).format(state.at)) : s.saved;
    default: return s[state.kind];
  }
}

function PublishDialog({ open, onClose, texts, issues, featured, busy, onPublish, describe }: {
  open: boolean; onClose: () => void; texts: EditorialContent; issues: Issue[]; featured: boolean; busy: boolean;
  onPublish: (featured: boolean) => Promise<void>; describe: (issue: Issue) => string;
}) {
  return <Dialog open={open} onClose={onClose} title={texts.publish}>
    <PublishForm onClose={onClose} texts={texts} issues={issues} featured={featured} busy={busy} onPublish={onPublish} describe={describe} />
  </Dialog>;
}

/** Mounted at each opening: the approval box always starts unchecked. */
function PublishForm({ onClose, texts, issues, featured, busy, onPublish, describe }: {
  onClose: () => void; texts: EditorialContent; issues: Issue[]; featured: boolean; busy: boolean;
  onPublish: (featured: boolean) => Promise<void>; describe: (issue: Issue) => string;
}) {
  const [approved, setApproved] = useState(false), [feature, setFeature] = useState(featured);
  return <form onSubmit={event => { event.preventDefault(); void onPublish(feature); }}>
      <p>{texts.publishDialog.intro}</p>
      {issues.length > 0 && <div className="workspace-checklist is-blocking" role="alert">
        <p>{texts.publishDialog.blocked}</p>
        <ul>{issues.map((issue, index) => <li key={`${issue.field}-${index}`}>{describe(issue)}</li>)}</ul>
      </div>}
      <label className="editorial-check"><input type="checkbox" required checked={approved} onChange={event => setApproved(event.target.checked)} />{texts.approve}</label>
      <label className="editorial-check"><input type="checkbox" checked={feature} onChange={event => setFeature(event.target.checked)} />{texts.featured}</label>
      <div className="admin-dialog-actions">
        <button className="button admin-primary" type="submit" disabled={busy || !approved || issues.length > 0}>
          {busy ? texts.publishDialog.publishing : texts.publishDialog.confirm}</button>
        <button className="admin-text-button" type="button" onClick={onClose}>{texts.panel.cancel}</button>
      </div>
    </form>;
}
