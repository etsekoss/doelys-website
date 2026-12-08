import type { ApplicationStatus } from "@/lib/recruitment-types";

export function ApplicationStatusBadge({ status, label }: { status: ApplicationStatus; label: string }) {
  return <span className={`status-chip application-status application-status-${status}`}>
    <span className="application-status-mark" aria-hidden="true" />{label}
  </span>;
}
