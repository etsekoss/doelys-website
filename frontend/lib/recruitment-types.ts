export const applicationStatuses = ["received", "reviewing", "shortlisted", "interview", "selected", "rejected"] as const;
export type ApplicationStatus = typeof applicationStatuses[number];
export type ApplicationKind = "offer" | "spontaneous";
export const applicationDate = (locale: "fr" | "en", value: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(value));
export type ApplicationSummary = { id: string; first_name: string; last_name: string; email: string; kind: ApplicationKind; source_offer_id: string | null; offer_title: string; status: ApplicationStatus; created_at: string };
export type ApplicationNote = { id: string; actor: string | null; text: string; created_at: string };
export type ApplicationStatusEvent = { id: string; actor: string | null; previous_status: ApplicationStatus | null; status: ApplicationStatus; created_at: string };
export type ApplicationDetail = ApplicationSummary & { revision: number; updated_at: string; locale: "fr" | "en"; phone: string; cover_letter: string; linkedin: string; portfolio: string; desired_role: string; document_state: "clean" | "deleting"; privacy_version: string; privacy_acknowledged_at: string; notes: ApplicationNote[]; history: ApplicationStatusEvent[] };
export type ApplicationPage = { items: ApplicationSummary[]; counts: Record<ApplicationStatus, number>; offers: {id:string; title:string}[]; total: number; page: number; page_size: number };
