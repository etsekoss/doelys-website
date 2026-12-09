"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/locales";
import type { RecruitmentContent } from "@/content/recruitment-fr";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { applicationDate as adminDate } from "@/lib/recruitment-types";
import { applicationStatuses, type ApplicationDetail, type ApplicationStatus } from "@/lib/recruitment-types";
import { ConfirmDialog } from "../editor/dialogs";
import { ApplicationStatusBadge } from "./application-status";
import { AdminPageHeader } from "../ui";

export function ApplicationFollowUp({ initial, csrf, locale, texts: t, canErase, children }: { initial: ApplicationDetail; csrf: string; locale: Locale; texts: RecruitmentContent; canErase: boolean; children: ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState(initial), [status, setStatus] = useState(initial.status), [note, setNote] = useState("");
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [noteInvalid, setNoteInvalid] = useState(false);
  const [notice, setNotice] = useState<{text:string; error:boolean; conflict?:boolean}>();
  const deleting = data.document_state === "deleting";
  async function act(action: "status" | "note" | "erase") {
    setBusy(true); setNotice(undefined); setNoteInvalid(false);
    try {
      const response = await fetch(`/${locale}/admin/applications/operations`, { method: "POST", cache: "no-store", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ action, id: data.id, revision: data.revision, ...(action === "status" ? { status } : action === "note" ? { text: note } : { confirmed: true }) }) });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNoteInvalid(action === "note" && response.status === 422);
        if (result.code === "erasure_pending") setData(previous => ({...previous, document_state:"deleting"}));
        setNotice({ text: result.code === "retention_hold" ? t.retentionHold : result.code === "erasure_pending" ? t.erasurePending : response.status === 409 ? t.conflict : response.status === 401 || response.status === 403 ? t.forbidden : response.status === 422 ? t.invalid : t.failure, error:true, conflict:response.status === 409 && result.code !== "retention_hold" });
      } else if (action === "erase") { router.push(`/${locale}/admin/applications?notice=erased`); }
      else { setData(result.application); setStatus(result.application.status); if (action === "note") setNote(""); setNotice({ text:action === "note" ? t.noteSaved:t.saved,error:false }); }
    } catch { setNotice({text:t.failure,error:true}); }
    finally { setBusy(false); setConfirm(false); }
  }
  return <div className="application-profile">
    <AdminPageHeader title={`${data.first_name} ${data.last_name}`} back={{ href: `/${locale}/admin/applications`, label: t.back }}>
      <div className="admin-page-meta application-current-status" aria-live="polite" aria-atomic="true"><span className="visually-hidden">{t.status} : </span><ApplicationStatusBadge status={data.status} label={t.statuses[data.status]}/></div>
    </AdminPageHeader>
    <noscript><p className="admin-notice" role="alert">{t.requiresScript}</p></noscript>
    {notice && <div className="admin-notice" role={notice.error ? "alert":"status"}><p>{notice.text}</p>{notice.conflict && <button className="admin-text-button" type="button" onClick={() => { if (!note || window.confirm(t.discard)) window.location.reload(); }}>{t.reload}</button>}</div>}
    {deleting && <p className="admin-notice" role="alert">{t.erasurePending}</p>}
    {children}
    <div className="application-follow-up">
    <section className="admin-panel application-treatment" aria-labelledby="application-follow-up"><h2 id="application-follow-up">{t.treatment}</h2>
      <div className="application-status-actions"><div className="admin-field"><label htmlFor="application-status">{t.status}</label><select id="application-status" value={status} disabled={busy || deleting} aria-describedby="application-status-hint" onChange={event => setStatus(event.target.value as ApplicationStatus)}>
        {applicationStatuses.map(value => <option value={value} key={value}>{t.statuses[value]}</option>)}
      </select></div>
      <button type="button" className="button admin-primary" disabled={busy || deleting || status === data.status} onClick={() => void act("status")}>{busy ? t.busy:t.saveStatus}</button>
      </div><p className="admin-hint" id="application-status-hint">{t.statusHint}</p>
    </section>
    <section className="admin-panel" aria-labelledby="application-notes"><h2 id="application-notes">{t.notes}</h2>
      <div className="admin-field"><label htmlFor="application-note">{t.noteLabel}</label><textarea id="application-note" rows={3} maxLength={4000} value={note} disabled={busy || deleting} aria-invalid={noteInvalid} aria-describedby={noteInvalid ? "note-hint note-error":"note-hint"} onChange={event => { setNote(event.target.value); setNoteInvalid(false); }} /></div>
      <p className="admin-hint" id="note-hint">{t.noteHint}</p>{noteInvalid && <p className="field-error" id="note-error">{t.noteInvalid}</p>}
      <button type="button" className="button admin-primary" disabled={busy || deleting || !note.trim()} onClick={() => void act("note")}>{t.addNote}</button>
      {data.notes.length ? <ol className="application-notes-list">{data.notes.map(item => <li key={item.id}><header className="application-note-meta"><span>{t.noteAuthor} <strong>{item.actor ?? t.deletedActor}</strong></span><time dateTime={item.created_at}>{adminDate(locale,item.created_at)}</time></header><p className="application-text">{item.text}</p></li>)}</ol> : <p className="admin-hint">{t.noNotes}</p>}
    </section>
    <section className="admin-panel" aria-labelledby="application-history"><h2 id="application-history">{t.history}</h2>
      {data.history.length ? <ol className="application-timeline">{data.history.map(item => <li key={item.id}><div className="application-transition">{item.previous_status ? <><ApplicationStatusBadge status={item.previous_status} label={t.statuses[item.previous_status]}/><span aria-hidden="true">→</span><span className="visually-hidden">{t.transitionTo}</span></> : <span className="admin-hint">{t.initial} :</span>}<ApplicationStatusBadge status={item.status} label={t.statuses[item.status]}/></div><p className="application-event-meta"><span>{item.actor ?? (item.previous_status ? t.deletedActor:t.system)}</span><time dateTime={item.created_at}>{adminDate(locale,item.created_at)}</time></p></li>)}</ol> : <p>{t.noHistory}</p>}
    </section>
    {canErase && <section className="admin-panel application-erasure" aria-label={t.erase}><p className="admin-hint">{t.eraseText}</p><button className="button admin-danger" type="button" disabled={busy} onClick={() => setConfirm(true)}>{t.erase}</button></section>}
    </div>
    {confirm && <ConfirmDialog open onClose={() => setConfirm(false)} title={t.erase} texts={locale === "fr" ? editorialFr:editorialEn} message={<p>{t.eraseText}</p>} check={t.eraseCheck} confirm={t.erase} danger onConfirm={() => act("erase")} />}
  </div>;
}
