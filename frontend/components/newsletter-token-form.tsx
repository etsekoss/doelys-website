"use client";

import { useState } from "react";
import type { NewsletterContent } from "@/content/newsletter-fr";
import type { TokenKind, TokenResult } from "@/lib/newsletter";
import type { Locale } from "@/lib/locales";

type Props = {
  kind: TokenKind;
  token: string;
  texts: NewsletterContent["pages"];
  home: string;
  locale: Locale;
  initialResult?: TokenResult | null;
};

/** Nothing happens until the visitor presses the button: link scanners only load the page. */
export function NewsletterTokenForm({ kind, token, texts, home, locale, initialResult = null }: Props) {
  const [result, setResult] = useState(initialResult), [pending, setPending] = useState(false);
  const page = texts[kind];

  if (result) {
    const done = result.status === "confirmed" || result.status === "unsubscribed";
    const message = done ? page.done : result.status === "invalid" ? texts.invalid : texts.failure;
    return (
      <>
        <p
          className={done ? "form-success" : "form-error"}
          role={done ? "status" : "alert"}
          tabIndex={-1}
          ref={(element) => element?.focus()}
        >
          {message}
        </p>
        <a className="button bg-navy text-white" href={home}>{texts.home}</a>
      </>
    );
  }

  return (
    <form action={`/${locale}/newsletter/submit`} method="post" className="newsletter-token-form" onSubmit={async event => {
      event.preventDefault();
      const body = new URLSearchParams({ kind, token });
      setPending(true);
      try {
        const response = await fetch(`/${locale}/newsletter/submit`, {
          method: "POST", body, headers: { Accept: "application/json" }, cache: "no-store",
        });
        const data = await response.json() as TokenResult;
        setResult(response.ok && ["confirmed", "unsubscribed", "invalid"].includes(data.status) ? data : { status: "failure" });
      } catch { setResult({ status: "failure" }); }
      finally { setPending(false); }
    }}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="token" value={token} />
      <button type="submit" className="button bg-navy text-white" disabled={pending}>
        {pending ? texts.pending : page.action}
      </button>
    </form>
  );
}
