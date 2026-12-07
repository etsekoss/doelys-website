import type { EditorialContent } from "@/content/editorial-fr";
import type { Locale } from "@/lib/locales";

/** Translated message and live-region role of a notice returned by an editorial action. */
export function editorialNoticeMessage(notice: unknown, texts: EditorialContent): [string, "status" | "alert"] | null {
  const messages: Record<string, [string, "status" | "alert"]> = {
    saved: [texts.saved, "status"], publishedNotice: [texts.publishedNotice, "status"], withdrawn: [texts.withdrawn, "status"],
    archived: [texts.manage.archivedNotice, "status"], restored: [texts.manage.restoredNotice, "status"], deleted: [texts.manage.removedNotice, "status"],
    referenceRemoved: [texts.references.removed, "status"], referenceInUse: [texts.references.inUse, "alert"],
    conflict: [texts.conflict, "alert"], invalid: [texts.invalid, "alert"], forbidden: [texts.forbidden, "alert"], failure: [texts.failure, "alert"],
    notFound: [texts.notFound, "alert"], mediaInUse: [texts.mediaInUse, "alert"],
  };
  return typeof notice === "string" && Object.hasOwn(messages, notice) ? messages[notice] : null;
}
export function EditorialNotice({ notice, texts }: { notice: unknown; texts: EditorialContent }) {
  const message = editorialNoticeMessage(notice, texts);
  return message ? <p className="admin-notice" role={message[1]}>{message[0]}</p> : null;
}
export function EditorialError({ status, texts, locale }: { status?: number; texts: EditorialContent; locale: Locale }) {
  return <section className="admin-panel" role="alert"><h1 className="section-title">{status === 403 ? texts.restricted : status === 404 ? texts.notFound : texts.unavailable}</h1>
    <a className="admin-text-button" href={`/${locale}/admin`}>{texts.retry}</a></section>;
}
export function EditorialHidden({ action, csrf, id, revision, language }: {
  action: string; csrf: string; id?: string; revision?: number; language?: Locale;
}) {
  return <><input type="hidden" name="action" value={action} /><input type="hidden" name="csrf" value={csrf} />
    {id && <input type="hidden" name="id" value={id} />}{revision !== undefined && <input type="hidden" name="expected_revision" value={revision} />}
    {language && <input type="hidden" name="language" value={language} />}</>;
}
