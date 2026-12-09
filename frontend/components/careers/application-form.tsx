"use client";

import { useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import type { ApplicationsContent } from "@/content/applications-fr";
import { applicationFields, applicationPrivacyVersion, maxCvBytes, type ApplicationField, type ApplicationResult } from "@/lib/applications";
import type { Locale } from "@/lib/locales";

const required = new Set<ApplicationField>(["first_name", "last_name", "email", "cv", "privacy"]);
const validCv = (file?: File) => !!file && file.name.toLowerCase().endsWith(".pdf") && file.size > 0 && file.size <= maxCvBytes;

export function ApplicationConfirmation({ texts: t }: { texts: ApplicationsContent }) {
  return <div className="application-confirmation" role="status" tabIndex={-1} ref={node => node?.focus()}>
    <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" /><path d="m9 16 5 5 9-10" /></svg>
    <p>{t.received}</p>
  </div>;
}

function CvUpload({ inputProps, locale, texts: t, onValidation }: {
  inputProps: InputHTMLAttributes<HTMLInputElement> & { id: string }; locale: Locale; texts: ApplicationsContent; onValidation: (invalid: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null), [file, setFile] = useState<File>(), [dragging, setDragging] = useState(false);
  const disabled = !!inputProps.disabled;
  const select = (files: FileList | File[]) => {
    if (disabled) return;
    if (files.length !== 1 || !validCv(files[0])) {
      if (input.current) input.current.value = "";
      setFile(undefined); onValidation(true); return;
    }
    setFile(files[0]); onValidation(false);
  };
  const size = file ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(file.size / (file.size >= 1024 * 1024 ? 1024 * 1024 : file.size >= 1024 ? 1024 : 1)) + " " + (file.size >= 1024 * 1024 ? t.upload.megabytes : file.size >= 1024 ? t.upload.kilobytes : t.upload.bytes) : "";
  return <>
    <div className={`cv-drop${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`} onDragOver={event => {
      event.preventDefault(); if (!disabled) { event.dataTransfer.dropEffect = "copy"; setDragging(true); }
    }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }} onDrop={event => {
      event.preventDefault(); setDragging(false);
      if (disabled || !input.current) return;
      const files = event.dataTransfer.files;
      if (files.length !== 1 || !validCv(files[0])) { select(files); return; }
      // The native input remains the source for FormData and required-field validation.
      try {
        const transfer = new DataTransfer(); transfer.items.add(files[0]); input.current.files = transfer.files; select(transfer.files);
      } catch { input.current.value = ""; setFile(undefined); onValidation(true); }
    }}>
      <div className="cv-drop-prompt" aria-hidden="true">
        <svg viewBox="0 0 32 32"><path d="M16 22V5m-6 6 6-6 6 6M6 22v5h20v-5" /></svg>
        <span className="cv-choose">{file ? t.upload.replace : t.upload.choose}</span><span>{t.upload.drop}</span>
      </div>
      <input {...inputProps} ref={input} type="file" accept="application/pdf,.pdf" onChange={event => select(event.target.files ?? [])} />
    </div>
    <div className="cv-selection">
      <p className="cv-file-info" role="status">{file ? <><strong>{file.name}</strong><span>{size}</span></> : t.upload.empty}</p>
      {file && <div className="cv-file-actions">
        <button type="button" className="admin-text-button" disabled={disabled} onClick={() => input.current?.click()}>{t.upload.replace}</button>
        <button type="button" className="admin-text-button" disabled={disabled} onClick={() => {
          if (input.current) { input.current.value = ""; input.current.focus(); }
          setFile(undefined); onValidation(false);
        }}>{t.upload.remove}</button>
      </div>}
    </div>
  </>;
}

export function ApplicationForm({ locale, offerId, submissionId, texts: t, initial }: {
  locale: Locale; offerId?: string; submissionId: string; texts: ApplicationsContent; initial?: ApplicationResult;
}) {
  const id = useId(), [result, setResult] = useState(initial), [pending, setPending] = useState(false);
  const fields = applicationFields.filter(field => field !== "desired_role" || !offerId);
  const validateCv = (invalid: boolean) => setResult(previous => {
    const fields = { ...previous?.fields }; delete fields.cv;
    if (invalid) return { status: "invalid", fields: { ...fields, cv: "invalid_cv" } };
    return previous?.status === "invalid" ? Object.keys(fields).length ? { ...previous, fields } : undefined : previous;
  });
  const errorText = (field: ApplicationField, code?: string) => field === "privacy" ? t.errors.privacy
    : field === "cv" ? code === "unsafe_cv" ? t.errors.unsafe : t.errors.cv
    : field === "email" ? t.errors.email : field === "linkedin" || field === "portfolio" ? t.errors.link : code === "required" ? t.errors.required : t.errors.invalid;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget, errors: Partial<Record<ApplicationField, string>> = {};
    for (const field of fields) {
      const element = form.elements.namedItem(field) as HTMLInputElement;
      if (!element.validity.valid) errors[field] = element.validity.valueMissing ? "required" : "invalid";
    }
    const file = (form.elements.namedItem("cv") as HTMLInputElement).files?.[0];
    if (!validCv(file)) errors.cv = "invalid_cv";
    if (Object.keys(errors).length) {
      setResult({ status: "invalid", fields: errors });
      (form.elements.namedItem(Object.keys(errors)[0]) as HTMLElement).focus(); return;
    }
    const body = new FormData(form);
    setPending(true);
    try {
      const response = await fetch(form.action, { method: "POST", body, headers: { Accept: "application/json" }, credentials: "same-origin" });
      const next = await response.json() as ApplicationResult;
      setResult(next);
      const first = Object.keys(next.fields ?? {})[0];
      if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
    } catch { setResult({ status: "failure" }); }
    finally { setPending(false); }
  }
  if (result?.status === "received") return <ApplicationConfirmation texts={t} />;
  return <><p className="application-intro">{t.intro}</p><form className="contact-form application-form" action={`/${locale}/applications/submit${offerId ? `?offer=${offerId}` : ""}`} method="post" encType="multipart/form-data" onSubmit={submit}
    ref={node => node?.setAttribute("novalidate", "")} aria-busy={pending}>
    <input type="hidden" name="submission_id" value={submissionId} /><input type="hidden" name="kind" value={offerId ? "offer" : "spontaneous"} />
    <input type="hidden" name="offer_id" value={offerId ?? ""} /><input type="hidden" name="privacy_version" value={applicationPrivacyVersion} />
    <p className="application-full">{t.required}</p>
    {result && result.status !== "invalid" && <p className="form-error application-full" role="alert">{result.status === "closed" ? t.closed : result.status === "too-many" ? t.tooMany : t.failure}</p>}
    {result?.status === "invalid" && <p className="form-error application-full" role="alert">{t.check}</p>}
    {fields.map(field => {
      const invalid = result?.fields?.[field], identifier = `${id}-${field}`;
      const props = { id: identifier, name: field, required: required.has(field), disabled: pending,
        "aria-invalid": !!invalid, "aria-describedby": [field === "cv" ? `${id}-cv-hint` : "", invalid ? `${identifier}-error` : ""].filter(Boolean).join(" ") || undefined };
      return <div key={field} className={field === "cover_letter" || field === "cv" || field === "privacy" ? "application-full" : ""}>
        {field !== "privacy" && <label htmlFor={identifier}>{t.fields[field]} {required.has(field) ? <span aria-hidden="true">*</span> : <span className="application-optional">({t.optional})</span>}</label>}
        {field === "privacy" ? <div className="application-privacy">
          <label htmlFor={identifier}><input {...props} type="checkbox" value="true" /> <span>{t.privacy} <span aria-hidden="true">*</span></span></label>
          <a href="#application-privacy-rules">{t.privacyLink}</a>
        </div> : field === "cv" ? <><CvUpload inputProps={props} locale={locale} texts={t} onValidation={validateCv} /><p className="admin-hint" id={`${id}-cv-hint`}>{t.cvHint}</p></>
          : field === "cover_letter" ? <textarea {...props} rows={6} maxLength={10000} />
            : <input {...props} type={field === "email" ? "email" : field === "phone" ? "tel" : field === "linkedin" || field === "portfolio" ? "url" : "text"}
              maxLength={field === "email" ? 254 : field === "linkedin" || field === "portfolio" ? 500 : 120}
              autoComplete={({ first_name: "given-name", last_name: "family-name", email: "email", phone: "tel" } as Record<string, string>)[field] ?? "off"} />}
        {invalid && <p className="field-error" id={`${identifier}-error`}>{errorText(field, invalid)}</p>}
      </div>;
    })}
    <div className="trap" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
    <button className="button admin-primary application-submit application-full" type="submit" disabled={pending || result?.status === "closed"}>{pending ? t.pending : t.submit}</button>
    <section className="application-full application-privacy-rules" id="application-privacy-rules" aria-labelledby={`${id}-privacy-title`}>
      <h2 id={`${id}-privacy-title`}>{t.fields.privacy}</h2><p>{t.privacyNotice}</p><a href={`/${locale}/contact`}>{t.contact}</a>
    </section>
  </form></>;
}
