"use client";

import { useRef, useState } from "react";
import type { AdminContent } from "@/content/admin-fr";
import { AdminIcon } from "./admin-icon";
import { AdminNav } from "./admin-nav";
import type { AdminNavGroup } from "./sections";

/** Small screens: the navigation opens in a modal side panel, closed with Escape, its button or the backdrop. */
export function AdminMobileMenu({ groups, navigation, home, texts }: {
  groups: AdminNavGroup[]; navigation: string; home: string; texts: AdminContent["shell"];
}) {
  const dialog = useRef<HTMLDialogElement>(null), opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => dialog.current?.close();
  return (
    <>
      <button ref={opener} type="button" className="admin-menu-button" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <AdminIcon name="menu" /><span className="visually-hidden">{texts.openMenu}</span>
      </button>
      <dialog ref={dialog} className="admin-drawer" aria-label={navigation} onClose={() => { setOpen(false); opener.current?.focus(); }}
        onClick={event => { if (event.target === dialog.current) close(); }}>
        {open && (
          <div className="admin-drawer-body">
            <div className="admin-sidebar-top">
              <a className="logo admin-logo" href={home}>DOELYS</a>
              <button type="button" className="admin-sidebar-toggle" onClick={close}>
                <AdminIcon name="close" /><span className="visually-hidden">{texts.closeMenu}</span>
              </button>
            </div>
            <div className="admin-sidebar-scroll"><AdminNav groups={groups} label={navigation} /></div>
          </div>
        )}
      </dialog>
    </>
  );
}
