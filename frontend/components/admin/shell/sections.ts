import type { AdminPermission, AdminSession } from "@/lib/admin-api";
import type { Locale } from "@/lib/locales";
import type { AdminIconName } from "./admin-icon";

/** Display preference of the sidebar, kept in this browser; it carries no account data. */
export const sidebarPreference = "doelys-admin-sidebar";

export type AdminSectionKey =
  | "overview" | "inquiries" | "publications" | "catalog" | "media" | "subscribers" | "campaigns" | "offers" | "applications" | "audit" | "account";
export type AdminGroupKey = "relations" | "content" | "communication" | "recruitment" | "administration";
export type AdminDetailKey = "inquiry" | "publication" | "campaign" | "offer" | "application";
export type AdminNavItem = { key: AdminSectionKey; href: string; label: string; icon: AdminIconName };
export type AdminNavGroup = { key: AdminGroupKey | null; label: string; items: AdminNavItem[] };

type Section = {
  key: AdminSectionKey; group: AdminGroupKey | null; path: string; icon: AdminIconName;
  permission?: AdminPermission; detail?: AdminDetailKey;
  /** Reached from the account menu rather than the sidebar. */
  hidden?: boolean;
};

/** Delivered modules only. Each entry needs the permission the API already requires for it. */
const sections: Section[] = [
  { key: "overview", group: null, path: "", icon: "home" },
  { key: "inquiries", group: "relations", path: "inquiries", icon: "mail", permission: "inquiries", detail: "inquiry" },
  { key: "publications", group: "content", path: "publications", icon: "document", permission: "publications", detail: "publication" },
  { key: "catalog", group: "content", path: "editorial", icon: "layers", permission: "publications" },
  { key: "media", group: "content", path: "editorial?tab=media", icon: "image", permission: "media" },
  { key: "subscribers", group: "communication", path: "newsletter", icon: "users", permission: "newsletter" },
  { key: "campaigns", group: "communication", path: "newsletter/campaigns", icon: "broadcast", permission: "newsletter", detail: "campaign" },
  { key: "offers", group: "recruitment", path: "offers", icon: "briefcase", permission: "careers", detail: "offer" },
  { key: "applications", group: "recruitment", path: "applications", icon: "candidates", permission: "careers", detail: "application" },
  { key: "audit", group: "administration", path: "security", icon: "shield", permission: "audit" },
  { key: "account", group: null, path: "account", icon: "account", hidden: true },
];
const groups: AdminGroupKey[] = ["relations", "content", "communication", "recruitment", "administration"];

export const sectionHref = (locale: Locale, path: string) =>
  `/${locale}/admin${path === "" || path.startsWith("#") ? path : `/${path}`}`;

/** The navigation groups of a session, in the order of the approved model, without empty groups. */
export function navigationFor(locale: Locale, session: AdminSession, labels: Record<AdminSectionKey | AdminGroupKey, string>) {
  const allowed = sections.filter(section => !section.hidden && (!section.permission || session.user.permissions.includes(section.permission)));
  const item = (section: Section): AdminNavItem =>
    ({ key: section.key, href: sectionHref(locale, section.path), label: labels[section.key], icon: section.icon });
  const result: AdminNavGroup[] = [{ key: null, label: "", items: allowed.filter(section => !section.group).map(item) }];
  for (const group of groups) {
    const items = allowed.filter(section => section.group === group).map(item);
    if (items.length) result.push({ key: group, label: labels[group], items });
  }
  return result;
}

export type AdminLocation = { section: AdminSectionKey; href: string; detail?: { key: AdminDetailKey; href: string; preview: boolean } };

/** Section of an administration address, its detail page and its preview, for the active link and the breadcrumb. */
export function locate(pathname: string, tab: string | null): AdminLocation {
  const match = /^\/(fr|en)\/admin\/?(.*)$/.exec(pathname);
  const locale = (match?.[1] ?? "fr") as Locale, rest = (match?.[2] ?? "").replace(/\/$/, "");
  if (rest === "editorial") return { section: tab === "media" ? "media" : "catalog", href: sectionHref(locale, tab === "media" ? "editorial?tab=media" : "editorial") };
  const section = sections.filter(entry => entry.path && !entry.path.includes("?") && !entry.path.startsWith("#") && (rest === entry.path || rest.startsWith(`${entry.path}/`)))
    .sort((first, second) => second.path.length - first.path.length)[0];
  if (!section) return { section: "overview", href: sectionHref(locale, "") };
  const [id, child] = rest.slice(section.path.length + 1).split("/");
  const href = sectionHref(locale, section.path);
  if (!id || !section.detail) return { section: section.key, href };
  return { section: section.key, href, detail: { key: section.detail, href: `${href}/${id}`, preview: child === "preview" } };
}
