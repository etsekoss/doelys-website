"use client";

import { useRef, useState } from "react";
import type { EditorialContent } from "@/content/editorial-fr";
import type { NewsletterContent } from "@/content/newsletter-fr";
import type { Locale } from "@/lib/locales";
import type { Subscriber } from "@/lib/newsletter-types";
import { ConfirmDialog } from "../editor/dialogs";
import { AdminRowMenu, closeRowMenu } from "../ui-client";
import { newsletterOperate } from "./operations";

type Props = {
  locale: Locale; csrf: string; subscriber: Pick<Subscriber, "id" | "email" | "status">; canErase: boolean;
  texts: NewsletterContent["admin"]; dialogTexts: EditorialContent; menuLabel: string;
};

/** Unsubscribe or erase one subscriber, each after an explicit confirmation. */
export function SubscriberActions({ locale, csrf, subscriber, canErase, texts, dialogTexts, menuLabel }: Props) {
  const [dialog, setDialog] = useState<"unsubscribe" | "erase" | null>(null), [error, setError] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const open = (target: HTMLElement, next: "unsubscribe" | "erase") => { opener.current = closeRowMenu(target); setDialog(next); };
  const close = () => { setDialog(null); const target = opener.current; requestAnimationFrame(() => target?.focus()); };
  const t = texts.subscriberList;
  const act = async (action: "unsubscribe" | "erase") => {
    const result = await newsletterOperate(locale, csrf, { action, id: subscriber.id, confirmed: true });
    if (!result.ok) {
      setDialog(null);
      setError(result.code === "retention_hold" ? texts.retentionHold : result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
      return;
    }
    const next = new URL(location.href);
    next.searchParams.set("notice", action === "erase" ? "erased" : "unsubscribed");
    location.assign(next);
  };
  const active = subscriber.status === "pending" || subscriber.status === "active";
  if (!active && !canErase) return null;
  return <div className="subscriber-actions">
    <AdminRowMenu label={menuLabel}>
      {active && <button type="button" className="admin-menu-item" onClick={event => open(event.currentTarget, "unsubscribe")}
        aria-label={`${t.unsubscribe} : ${subscriber.email}`}>{t.unsubscribe}</button>}
      {canErase && <button type="button" className="admin-menu-item is-danger" onClick={event => open(event.currentTarget, "erase")}
        aria-label={`${t.erase} : ${subscriber.email}`}>{t.erase}</button>}
    </AdminRowMenu>
    {error && <p className="field-error" role="alert">{error}</p>}
    <ConfirmDialog open={dialog === "unsubscribe"} onClose={close} texts={dialogTexts}
      title={t.unsubscribeTitle.replace("{email}", subscriber.email)} message={<p>{t.unsubscribeText}</p>}
      confirm={t.unsubscribe} onConfirm={() => act("unsubscribe")} />
    {canErase && <ConfirmDialog open={dialog === "erase"} onClose={close} texts={dialogTexts} danger
      title={t.eraseTitle.replace("{email}", subscriber.email)} message={<p>{t.eraseText}</p>}
      check={t.eraseConfirm} confirm={t.erase} onConfirm={() => act("erase")} />}
  </div>;
}
