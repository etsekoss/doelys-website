"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import type { EditorialContent } from "@/content/editorial-fr";
import { privateImageSrc, safeHref, slugFromTitle, type AuthorKind, type EditorialAuthor, type EditorialCategory, type EditorialMedia } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import type { FieldIssue } from "./operations";

/**
 * Native modal dialog: focus is trapped, Escape closes it and focus returns to the opener. Its
 * content is mounted only while it is open, so each opening starts from a fresh form state.
 */
export function Dialog({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className={wide ? "admin-dialog admin-dialog-wide" : "admin-dialog"} aria-labelledby={`${id}-title`} onClose={onClose}>
    {open && <><h2 id={`${id}-title`}>{title}</h2>{children}</>}
  </dialog>;
}

export function LinkDialog({ editor, open, onClose, texts }: { editor: Editor; open: boolean; onClose: () => void; texts: EditorialContent }) {
  return <Dialog open={open} onClose={onClose} title={texts.linkDialog.title}><LinkForm editor={editor} onClose={onClose} texts={texts} /></Dialog>;
}

function LinkForm({ editor, onClose, texts }: { editor: Editor; onClose: () => void; texts: EditorialContent }) {
  const t = texts.linkDialog, id = useId();
  const [url, setUrl] = useState(() => String(editor.getAttributes("link").href ?? "")), [invalid, setInvalid] = useState(false);
  const apply = (event: FormEvent) => {
    event.preventDefault();
    const href = safeHref(url.trim());
    if (!href) { setInvalid(true); return; }
    const { empty } = editor.state.selection;
    if (empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    onClose();
  };
  return <form onSubmit={apply} noValidate>
      <label htmlFor={`${id}-url`}>{t.url}</label>
      <input id={`${id}-url`} value={url} onChange={event => setUrl(event.target.value)} maxLength={2000} autoFocus inputMode="url"
        aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ""}`} aria-invalid={invalid} />
      <p id={`${id}-hint`} className="admin-hint">{t.hint}</p>
      {invalid && <p id={`${id}-error`} className="field-error" role="alert">{t.invalid}</p>}
      <div className="admin-dialog-actions">
        <button className="button admin-primary" type="submit">{t.apply}</button>
        {editor.isActive("link") && <button className="admin-text-button" type="button" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); onClose(); }}>{t.remove}</button>}
        <button className="admin-text-button" type="button" onClick={onClose}>{texts.panel.cancel}</button>
      </div>
    </form>;
}

type ImageSource = { imageSrc?: (id: string) => string };

export function MediaDialog({ open, onClose, title, media, locale, texts, canUpload, onUpload, onSelect, imageSrc }: {
  open: boolean; onClose: () => void; title: string; media: EditorialMedia[]; locale: Locale; texts: EditorialContent;
  canUpload: boolean; onUpload: (file: File) => Promise<EditorialMedia | null>; onSelect: (media: EditorialMedia) => void;
} & ImageSource) {
  return <Dialog open={open} onClose={onClose} title={title} wide>
    <MediaPicker onClose={onClose} media={media} locale={locale} texts={texts} canUpload={canUpload} onUpload={onUpload} onSelect={onSelect} imageSrc={imageSrc} />
  </Dialog>;
}

function MediaPicker({ onClose, media, locale, texts, canUpload, onUpload, onSelect, imageSrc }: {
  onClose: () => void; media: EditorialMedia[]; locale: Locale; texts: EditorialContent;
  canUpload: boolean; onUpload: (file: File) => Promise<EditorialMedia | null>; onSelect: (media: EditorialMedia) => void;
} & ImageSource) {
  const t = texts.mediaDialog, id = useId();
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setFailed(false);
    const created = await onUpload(file);
    setBusy(false);
    if (created) { onSelect(created); onClose(); } else setFailed(true);
  };
  return <>
    {canUpload ? <div className="media-upload">
      <label htmlFor={`${id}-file`} className="button admin-primary">{t.importImage}</label>
      <input id={`${id}-file`} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
        onChange={event => void upload(event.target.files?.[0])} aria-describedby={`${id}-hint`} />
      <p id={`${id}-hint`} className="admin-hint">{texts.mediaHint}</p>
      <p role="status" className="admin-hint">{busy ? t.uploading : ""}</p>
      {failed && <p className="field-error" role="alert">{t.uploadFailed}</p>}
    </div> : <p className="admin-hint">{t.noPermission}</p>}
    <h3>{t.library}</h3>
    {media.length ? <ul className="media-picker">{media.map(item => <li key={item.id}>
      <button type="button" onClick={() => { onSelect(item); onClose(); }} aria-label={t.select.replace("{label}", item.label)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private image served by an authenticated route */}
        <img src={imageSrc?.(item.id) ?? privateImageSrc(locale, item.id)} alt="" loading="lazy" width={item.width} height={item.height} />
        <span>{item.label}</span>
      </button>
    </li>)}</ul> : <p className="admin-hint">{texts.noMedia}</p>}
    <div className="admin-dialog-actions"><button className="admin-text-button" type="button" onClick={onClose}>{texts.panel.close}</button></div>
  </>;
}

type ReferenceResult = { ok: true; record: EditorialAuthor | EditorialCategory } | { ok: false; fields: FieldIssue[]; status: number };

export function ReferenceDialog({ kind, open, onClose, texts, onCreate }: {
  kind: "author" | "category"; open: boolean; onClose: () => void; texts: EditorialContent;
  onCreate: (values: Record<string, string>) => Promise<ReferenceResult>;
}) {
  return <Dialog open={open} onClose={onClose} title={kind === "author" ? texts.panel.newAuthor : texts.panel.newCategory}>
    <ReferenceForm kind={kind} onClose={onClose} texts={texts} onCreate={onCreate} />
  </Dialog>;
}

function ReferenceForm({ kind, onClose, texts, onCreate }: {
  kind: "author" | "category"; onClose: () => void; texts: EditorialContent;
  onCreate: (values: Record<string, string>) => Promise<ReferenceResult>;
}) {
  const id = useId(), p = texts.panel;
  const [values, setValues] = useState((): Record<string, string> => kind === "author" ? { kind: "person" } : {});
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const set = (name: string, value: string) => setValues(current => {
    const next = { ...current, [name]: value };
    // Category addresses follow the names until they are edited.
    if (name === "name_fr" && (current.slug_fr ?? "") === slugFromTitle(current.name_fr ?? "")) next.slug_fr = slugFromTitle(value);
    if (name === "name_en" && (current.slug_en ?? "") === slugFromTitle(current.name_en ?? "")) next.slug_en = slugFromTitle(value);
    return next;
  });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await onCreate(values);
    setBusy(false);
    if (result.ok) { onClose(); return; }
    setError(result.status === 409 ? texts.fieldErrors.taken : result.status === 422 ? texts.fieldErrors.invalid : texts.failure);
  };
  const input = (name: string, label: string, options: { required?: boolean; max: number; multiline?: boolean }) => <div className="admin-field">
    <label htmlFor={`${id}-${name}`}>{label}{options.required && <><span aria-hidden="true"> *</span><span className="visually-hidden"> ({p.required})</span></>}</label>
    {options.multiline
      ? <textarea id={`${id}-${name}`} rows={3} maxLength={options.max} value={values[name] ?? ""} onChange={event => set(name, event.target.value)} />
      : <input id={`${id}-${name}`} maxLength={options.max} required={options.required} value={values[name] ?? ""} onChange={event => set(name, event.target.value)} />}
  </div>;
  return <form onSubmit={submit}>
      {kind === "author" ? <>
        {input("name", texts.name, { required: true, max: 120 })}
        <fieldset className="admin-choice"><legend>{p.kind}</legend>
          {(["person", "organization"] as AuthorKind[]).map(value => <label key={value}>
            <input type="radio" name={`${id}-kind`} value={value} checked={(values.kind ?? "person") === value} onChange={() => set("kind", value)} />{p[value]}
          </label>)}
        </fieldset>
        {input("bio_fr", `${texts.biography} (${texts.french})`, { max: 1500, multiline: true })}
        {input("bio_en", `${texts.biography} (${texts.english})`, { max: 1500, multiline: true })}
      </> : <>
        {input("name_fr", `${texts.name} (${texts.french})`, { required: true, max: 120 })}
        {input("slug_fr", `${texts.categorySlug} (${texts.french})`, { required: true, max: 100 })}
        {input("name_en", `${texts.name} (${texts.english})`, { max: 120 })}
        {input("slug_en", `${texts.categorySlug} (${texts.english})`, { max: 100 })}
        <p className="admin-hint">{texts.panel.slugHelp}</p>
      </>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="admin-dialog-actions">
        <button className="button admin-primary" type="submit" disabled={busy}>{p.create}</button>
        <button className="admin-text-button" type="button" onClick={onClose}>{p.cancel}</button>
      </div>
    </form>;
}

export function ConfirmDialog({ open, onClose, title, message, check, confirm, danger = false, onConfirm, texts }: {
  open: boolean; onClose: () => void; title: string; message?: ReactNode; check?: string; confirm: string; danger?: boolean;
  onConfirm: () => Promise<void> | void; texts: EditorialContent;
}) {
  return <Dialog open={open} onClose={onClose} title={title}>
    <ConfirmForm onClose={onClose} message={message} check={check} confirm={confirm} danger={danger} onConfirm={onConfirm} texts={texts} />
  </Dialog>;
}

function ConfirmForm({ onClose, message, check, confirm, danger, onConfirm, texts }: {
  onClose: () => void; message?: ReactNode; check?: string; confirm: string; danger: boolean;
  onConfirm: () => Promise<void> | void; texts: EditorialContent;
}) {
  const [checked, setChecked] = useState(false), [busy, setBusy] = useState(false);
  return <form onSubmit={async event => { event.preventDefault(); setBusy(true); await onConfirm(); setBusy(false); }}>
      {message && <div className="admin-dialog-message">{message}</div>}
      {check && <label className="editorial-check"><input type="checkbox" required checked={checked} onChange={event => setChecked(event.target.checked)} />{check}</label>}
      <div className="admin-dialog-actions">
        <button className={danger ? "button admin-danger" : "button admin-primary"} type="submit" disabled={busy || (!!check && !checked)}>{confirm}</button>
        <button className="admin-text-button" type="button" onClick={onClose}>{texts.panel.cancel}</button>
      </div>
    </form>;
}
