"use client";

import { useActionState } from "react";
import type { AdminContent } from "@/content/admin-fr";
import { loginAdmin } from "@/lib/admin-actions";
import type { Locale } from "@/lib/locales";

export function AdminLoginForm({ locale, texts }: { locale: Locale; texts: AdminContent }) {
  const [state, action, pending] = useActionState(loginAdmin, {});
  return (
    <form className="admin-form" action={action}>
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor="admin-username">{texts.username}</label>
      <input id="admin-username" name="username" autoComplete="username" required
        maxLength={64} defaultValue={state.username} autoCapitalize="none" spellCheck={false} />
      <label htmlFor="admin-password">{texts.password}</label>
      <input id="admin-password" name="password" type="password" autoComplete="current-password"
        required maxLength={128} />
      <label htmlFor="admin-code">{texts.code}</label>
      <input id="admin-code" name="code" autoComplete="one-time-code" required maxLength={64}
        aria-describedby="admin-code-hint" autoCapitalize="none" spellCheck={false} />
      <p className="admin-hint" id="admin-code-hint">{texts.codeHint}</p>
      {state.error && <p className="admin-error" role="alert" tabIndex={-1}
        ref={element => element?.focus()}>{texts[state.error]}</p>}
      <button className="button admin-primary" type="submit" disabled={pending}>
        {pending ? texts.pending : texts.signIn}
      </button>
    </form>
  );
}
