"use client";

import { type FormEvent, useActionState, useId, useState, useTransition } from "react";
import type { NewsletterContent } from "@/content/newsletter-fr";
import type { Locale } from "@/lib/locales";
import type { SubscriptionField, SubscriptionResult } from "@/lib/newsletter";
import { subscribeToNewsletter } from "@/lib/newsletter-actions";

type Props = {
  locale: Locale;
  texts: NewsletterContent["form"];
  privacy: { href: string; title: string };
};

/** Compact footer form. Works without scripts: it then posts to the same Server Action. */
export function NewsletterForm({ locale, texts, privacy }: Props) {
  const id = useId();
  const [resultWithoutScripts, formAction] = useActionState(subscribeToNewsletter, null);
  const [clientResult, setResult] = useState<SubscriptionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const result = clientResult ?? resultWithoutScripts;
  const invalid = (field: SubscriptionField) => result?.invalidFields?.includes(field) ?? false;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.namedItem("email") as HTMLInputElement;
    const consent = form.elements.namedItem("consent") as HTMLInputElement;
    const invalidFields: SubscriptionField[] = [];
    if (!email.value.trim() || !email.validity.valid) invalidFields.push("email");
    if (!consent.checked) invalidFields.push("consent");
    if (invalidFields.length) {
      setResult({ status: "invalid", invalidFields });
      (invalidFields[0] === "email" ? email : consent).focus();
      return;
    }
    startTransition(async () => {
      const response = await subscribeToNewsletter(null, new FormData(form)).catch(
        (): SubscriptionResult => ({ status: "failure" }),
      );
      setResult(response);
      if (response.invalidFields?.length) {
        (form.elements.namedItem(response.invalidFields[0]) as HTMLElement).focus();
      }
    });
  }

  if (result?.status === "success") {
    return (
      <p className="newsletter-success" role="status" tabIndex={-1} ref={(element) => element?.focus()}>
        {texts.success}
      </p>
    );
  }

  return (
    <form
      className="newsletter-form"
      action={formAction}
      onSubmit={submit}
      // The browser's own messages are only useful when scripts are disabled.
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      <label className="sr-only" htmlFor={`${id}-email`}>{texts.label}</label>
      <div className="newsletter-row">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder={texts.placeholder}
          defaultValue={result?.email}
          required
          aria-invalid={invalid("email")}
          aria-describedby={invalid("email") ? `${id}-email-error` : undefined}
        />
        <button type="submit" className="newsletter-submit" disabled={pending}>
          {pending ? texts.pending : texts.submit}
        </button>
      </div>
      {invalid("email") && <p id={`${id}-email-error`} className="newsletter-field-error">{texts.errors.email}</p>}
      <div className="newsletter-consent">
        <input
          id={`${id}-consent`}
          name="consent"
          type="checkbox"
          required
          aria-invalid={invalid("consent")}
          aria-describedby={invalid("consent") ? `${id}-consent-error` : undefined}
        />
        <label htmlFor={`${id}-consent`}>{texts.consent}</label>
      </div>
      {invalid("consent") && <p id={`${id}-consent-error`} className="newsletter-field-error">{texts.errors.consent}</p>}
      <p className="newsletter-privacy">
        {texts.privacy} <a href={privacy.href}>{privacy.title}</a>
      </p>
      <input type="hidden" name="locale" value={locale} />
      <div className="trap" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {(result?.status === "failure" || result?.status === "too-many") && (
        <p className="newsletter-error" role="alert">
          {result.status === "failure" ? texts.failure : texts.tooMany}
        </p>
      )}
    </form>
  );
}
