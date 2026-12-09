"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useId } from "react";
import { AdminIcon } from "./admin-icon";
import { locate, type AdminNavGroup } from "./sections";

/** Where the current page sits in the administration: active link and breadcrumb. */
export function useAdminLocation() {
  return locate(usePathname(), useSearchParams().get("tab"));
}

type Tip = (text: string | null, anchor?: HTMLElement) => void;

/** The module links, grouped as in the approved model. In the reduced sidebar, labels become tooltips. */
export function AdminNav({ groups, label, onTip }: { groups: AdminNavGroup[]; label: string; onTip?: Tip }) {
  const { section } = useAdminLocation();
  const id = useId();
  return (
    <nav className="admin-nav" aria-label={label}>
      {groups.map(group => (
        <div className="admin-nav-section" key={group.key ?? "main"}>
          {group.key && <p className="admin-nav-group" id={`${id}-${group.key}`}><span>{group.label}</span></p>}
          <ul aria-labelledby={group.key ? `${id}-${group.key}` : undefined}>
            {group.items.map(item => (
              <li key={item.key}>
                <a href={item.href} aria-current={item.key === section ? "page" : undefined}
                  onPointerEnter={event => onTip?.(item.label, event.currentTarget)} onPointerLeave={() => onTip?.(null)}
                  onFocus={event => onTip?.(item.label, event.currentTarget)} onBlur={() => onTip?.(null)}>
                  <AdminIcon name={item.icon} />
                  <span className="admin-nav-label">{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
