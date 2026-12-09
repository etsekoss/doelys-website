"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "./editor/dialogs";
import { AdminIcon } from "./shell/admin-icon";

const noSubscription = () => () => {};
/** False in the server markup and until hydration, so the native fallback is what renders without scripts. */
const useScripted = () => useSyncExternalStore(noSubscription, () => true, () => false);

/** Closes the row menu that holds an element and returns its button, to give the focus back later. */
export function closeRowMenu(element: Element | null) {
  const details = element?.closest("details.admin-row-menu");
  if (details instanceof HTMLDetailsElement) details.open = false;
  return details?.querySelector("summary") ?? null;
}

/** Places an open panel under its button, or above it when the space below runs out. */
function placePanel(details: HTMLDetailsElement | null, box: HTMLElement | null, flip: boolean) {
  const button = details?.querySelector("summary");
  if (!details || !box || !button) return;
  const anchor = button.getBoundingClientRect();
  box.style.position = "fixed";
  box.style.right = `${Math.max(8, window.innerWidth - anchor.right)}px`;
  const below = anchor.bottom + 6, height = box.offsetHeight, above = anchor.top - 6 - height;
  box.style.top = `${flip && below + height > window.innerHeight - 8 && above > 8 ? above : below}px`;
}

/**
 * Row actions behind a "more" button, as a native disclosure that also opens without scripts.
 * With scripts the panel is placed against the viewport, so a scrolling table never clips it, and
 * follows its button when the page scrolls. Escape closes it and returns the focus to its button;
 * an outside click or a resize closes it.
 */
export function AdminRowMenu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null), panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const details = menu.current;
    if (!details) return;
    const toggle = () => { if (details.open) placePanel(details, panel.current, true); };
    const close = (event: Event) => {
      if (!details.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        details.open = false;
        details.querySelector("summary")?.focus();
        return;
      }
      if (event.type === "click" && details.contains(event.target as Node)) return;
      details.open = false;
    };
    const follow = (event: Event) => {
      if (details.open && !panel.current?.contains(event.target as Node)) placePanel(details, panel.current, true);
    };
    details.addEventListener("toggle", toggle);
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", close);
    return () => {
      details.removeEventListener("toggle", toggle);
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", close);
    };
  }, []);
  return <details className="admin-row-menu" ref={menu}>
    <summary aria-label={label} title={label} onClick={() => { if (!menu.current?.open) placePanel(menu.current, panel.current, false); }}>
      <AdminIcon name="more" />
    </summary>
    <div className="admin-row-menu-panel" ref={panel}>{children}</div>
  </details>;
}

/**
 * Action that asks for a confirmation in a modal window. Its content is the server form itself;
 * an element marked data-dialog-close cancels. Without scripts the same form unfolds in place.
 */
export function AdminConfirmAction({ label, title, children, danger = false, accessibleLabel }: {
  label: string; title: string; children: ReactNode; danger?: boolean; accessibleLabel?: string;
}) {
  const scripted = useScripted();
  const [open, setOpen] = useState(false), opener = useRef<Element | null>(null);
  const itemClass = danger ? "admin-menu-item is-danger" : "admin-menu-item";
  if (!scripted) return <details className="admin-confirm">
    <summary className={itemClass} aria-label={accessibleLabel}>{label}</summary>
    <div className="admin-confirm-panel">{children}</div>
  </details>;
  const close = () => {
    setOpen(false);
    const target = opener.current;
    requestAnimationFrame(() => { if (target instanceof HTMLElement) target.focus(); });
  };
  const cancel = (event: MouseEvent) => { if ((event.target as Element).closest("[data-dialog-close]")) close(); };
  return <>
    <button type="button" className={itemClass} aria-label={accessibleLabel} onClick={event => {
      opener.current = closeRowMenu(event.currentTarget) ?? event.currentTarget;
      setOpen(true);
    }}>{label}</button>
    {open && createPortal(<Dialog open onClose={close} title={title}>
      <div className="admin-confirm-dialog" onClick={cancel}>{children}</div>
    </Dialog>, document.body)}
  </>;
}
