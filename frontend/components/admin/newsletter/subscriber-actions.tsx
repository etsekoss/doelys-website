"use client";

import { useState } from "react";
import type { EditorialContent } from "@/content/editorial-fr";
import type { NewsletterContent } from "@/content/newsletter-fr";
import type { Locale } from "@/lib/locales";
import type { Subscriber } from "@/lib/newsletter-types";
import { ConfirmDialog } from "../editor/dialogs";
import { newsletterOperate } from "./operations";

type Props = {
  locale: Locale; csrf: string; subscriber: Pick<Subscriber, "id" | "email" | "status">; canErase: boolean;
  texts: NewsletterContent["admin"]; dialogTexts: EditorialContent;
};

/** Unsubscribe or erase one subscriber, each after an explicit confirmation. */
export function SubscriberActions({ locale, csrf, subscriber, canErase, texts, dialogTexts }: Props) {
  const [dialog, setDialog] = useState<"unsubscribe" | "erase" | null>(null), [error, setError] = useState("");
  const t = texts.subscriberList;
  const act = async (action: "unsubscribe" | "erase") => {
    const result = await newsletterOperate(locale, csrf, { action, id: subscriber.id, confirmed: true });
    if (!result.ok) {
      setDialog(null);
      setError(result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
      return;
    }
    const next = new URL(location.href);
    next.searchParams.set("notice", action === "erase" ? "erased" : "unsubscribed");
    location.assign(next);
  };
  const active = subscriber.status === "pending" || subscriber.status === "active";
  if (!active && !canErase) return null;
  return <div className="subscriber-actions">
    {active && <button type="button" className="admin-text-button" onClick={() => setDialog("unsubscribe")}
      aria-label={`${t.unsubscribe} : ${subscriber.email}`}>{t.unsubscribe}</button>}
    {canErase && <button type="button" className="admin-text-button danger" onClick={() => setDialog("erase")}
      aria-label={`${t.erase} : ${subscriber.email}`}>{t.erase}</button>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <ConfirmDialog open={dialog === "unsubscribe"} onClose={() => setDialog(null)} texts={dialogTexts}
      title={t.unsubscribeTitle.replace("{email}", subscriber.email)} message={<p>{t.unsubscribeText}</p>}
      confirm={t.unsubscribe} onConfirm={() => act("unsubscribe")} />
    {canErase && <ConfirmDialog open={dialog === "erase"} onClose={() => setDialog(null)} texts={dialogTexts} danger
      title={t.eraseTitle.replace("{email}", subscriber.email)} message={<p>{t.eraseText}</p>}
      check={t.eraseConfirm} confirm={t.erase} onConfirm={() => act("erase")} />}
  </div>;
}
