"use client";

import { useRef, useState, type ReactNode } from "react";
import type { EditorialContent } from "@/content/editorial-fr";
import { editorialNoticeMessage } from "./editorial-status";

/** Native fallback, with progressive enhancement that retains edits after an error. */
export function EditorialForm({ children, action, texts, multipart = false }: {
  children: ReactNode; action: string; texts: EditorialContent; multipart?: boolean;
}) {
  const [pending, setPending] = useState(false), [error, setError] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  return <form className="admin-form editorial-form" action={action} method="post" encType={multipart ? "multipart/form-data" : undefined}
    onSubmit={async event => {
      event.preventDefault();
      if (pending) return;
      setPending(true); setError("");
      const data = new FormData(event.currentTarget);
      try {
        const body = multipart ? data : new URLSearchParams([...data].map(([key, value]) => [key, String(value)]));
        const response = await fetch(action, { method: "POST", body, headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(response.status === 413 ? "invalid" : "failure");
        const result = await response.json() as { ok: boolean; href: string; notice?: string };
        if (result.ok) { window.location.assign(result.href); return; }
        setError(editorialNoticeMessage(result.notice, texts)?.[0] ?? texts.failure);
      } catch (error) { setError(error instanceof Error && error.message === "invalid" ? texts.invalid : texts.failure); }
      setPending(false);
      requestAnimationFrame(() => alert.current?.focus());
    }}>
    {error && <p ref={alert} className="admin-error" role="alert" tabIndex={-1}>{error}</p>}
    <fieldset disabled={pending}>{children}</fieldset>
  </form>;
}
