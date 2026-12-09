import type { ReactNode } from "react";
import { AdminIcon, type AdminIconName } from "./shell/admin-icon";

/**
 * Shared building blocks of the administration pages. The dashboard sets the visual reference:
 * one heading per page, its creation action at the top right, white panels and dense tables.
 */
export function AdminPageHeader({ title, lead, back, actions, children, titleId }: {
  title: ReactNode; lead?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; children?: ReactNode; titleId?: string;
}) {
  return <header className="admin-page-header">
    <div className="admin-page-heading">
      {back && <a className="admin-back" href={back.href}><AdminIcon name="arrowLeft" />{back.label}</a>}
      <h1 className="admin-page-title" id={titleId}>{title}</h1>
      {lead && <p className="admin-page-lead">{lead}</p>}
      {children}
    </div>
    {actions && <div className="admin-page-actions">{actions}</div>}
  </header>;
}

/** Button content with its leading icon, for page actions such as "New publication". */
export function AdminButtonLabel({ icon, children }: { icon: AdminIconName; children: ReactNode }) {
  return <><AdminIcon name={icon} /><span>{children}</span></>;
}

/** The table keeps its semantics on small screens: it scrolls inside its focusable region. */
export function AdminTable({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div className="admin-table-wrap" role="region" aria-label={label} tabIndex={0}>
    <table className={className ? `admin-table ${className}` : "admin-table"}>{children}</table>
  </div>;
}

/** Empty list or no match: a short explanation and, where useful, the way forward. */
export function AdminEmpty({ title, text, icon = "inbox", children }: {
  title: string; text?: ReactNode; icon?: AdminIconName; children?: ReactNode;
}) {
  return <div className="admin-empty">
    <span className="admin-empty-icon"><AdminIcon name={icon} /></span>
    <h2>{title}</h2>
    {text && <p>{text}</p>}
    {children}
  </div>;
}

/** Previous and next pages around the current position; hidden when everything fits on one page. */
export function AdminPagination({ label, position, previous, next }: {
  label: string; position: ReactNode;
  previous?: { href: string; label: string }; next?: { href: string; label: string };
}) {
  if (!previous && !next) return null;
  return <nav className="admin-pagination" aria-label={label}>
    <span className="admin-pagination-position">{position}</span>
    <span className="admin-pagination-links">
      {previous && <a className="button admin-secondary" href={previous.href}><AdminIcon name="arrowLeft" />{previous.label}</a>}
      {next && <a className="button admin-secondary" href={next.href}>{next.label}<AdminIcon name="arrowRight" /></a>}
    </span>
  </nav>;
}

/** Number of results above a list, announced after a filter change. */
export function AdminCount({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return <p className="admin-count" role={live ? "status" : undefined}>{children}</p>;
}
