"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Account menu as a native disclosure, so that it also opens without scripts.
 * Scripts add Escape, which returns the focus to its button, and closing on an outside click.
 */
export function AdminProfileMenu({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent | KeyboardEvent) => {
      const details = menu.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false;
        details.querySelector("summary")?.focus();
      } else if (!details.contains(event.target as Node)) details.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);
  return (
    <details className="admin-profile" ref={menu}>
      <summary>{summary}</summary>
      <div className="admin-profile-menu">{children}</div>
    </details>
  );
}
