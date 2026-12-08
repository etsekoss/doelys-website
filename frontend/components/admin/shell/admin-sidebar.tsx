"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { AdminContent } from "@/content/admin-fr";
import { AdminIcon } from "./admin-icon";
import { AdminNav } from "./admin-nav";
import { sidebarPreference, type AdminNavGroup } from "./sections";

type Props = {
  groups: AdminNavGroup[]; navigation: string; home: string; texts: AdminContent["shell"]; initiallyCollapsed: boolean;
};

/** Desktop sidebar. Reduced, it shows icons only; their labels stay readable by assistive technologies. */
export function AdminSidebar({ groups, navigation, home, texts, initiallyCollapsed }: Props) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const hide = useRef<number | undefined>(undefined), navId = useId();

  // The tooltip follows hover and keyboard focus, can be hovered itself and closes with Escape.
  const showTip = useCallback((text: string | null, anchor?: HTMLElement) => {
    window.clearTimeout(hide.current);
    if (!text || !anchor) { hide.current = window.setTimeout(() => setTip(null), 150); return; }
    const box = anchor.getBoundingClientRect();
    setTip({ text, top: box.top + box.height / 2, left: box.right + 16 });
  }, []);
  useEffect(() => {
    if (!tip) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setTip(null); };
    const close = () => setTip(null);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [tip]);
  useEffect(() => () => window.clearTimeout(hide.current), []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    setTip(null);
    document.cookie = `${sidebarPreference}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=strict${location.protocol === "https:" ? "; secure" : ""}`;
  };

  return (
    <aside className={`admin-sidebar${collapsed ? " is-collapsed" : ""}`}>
      <div className="admin-sidebar-top">
        <a className="logo admin-logo" href={home}><span className="admin-nav-label">DOELYS</span></a>
        <button type="button" className="admin-sidebar-toggle" aria-controls={navId} aria-expanded={!collapsed} onClick={toggle}>
          <AdminIcon name={collapsed ? "expand" : "collapse"} />
          <span className="visually-hidden">{collapsed ? texts.expand : texts.collapse}</span>
        </button>
      </div>
      <div className="admin-sidebar-scroll" id={navId}>
        <AdminNav groups={groups} label={navigation} onTip={collapsed ? showTip : undefined} />
      </div>
      {tip && (
        <div className="admin-tooltip" aria-hidden="true" style={{ top: tip.top, left: tip.left }}
          onPointerEnter={() => window.clearTimeout(hide.current)} onPointerLeave={() => setTip(null)}>
          {tip.text}
        </div>
      )}
    </aside>
  );
}
