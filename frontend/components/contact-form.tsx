"use client";

import { type FormEvent, useActionState, useId, useState, useTransition } from "react";
import type { Content } from "@/content";
import { submitInquiry } from "@/lib/actions";
import { type InquiryField, type InquiryResult, inquiryFields } from "@/lib/inquiries";
import type { Locale } from "@/lib/locales";

type Props = {
  locale: Locale;
  texts: Content["contact"];
  privacy: { href: string; title: string };
  onSuccess?: () => void;
};

const constraints = {
  name: { autoComplete: "name", minLength: 2, maxLength: 120 },
  email: { autoComplete: "email", type: "email", maxLength: 254 },
  message: { minLength: 10, maxLength: 3000 },
};

/** Works without scripts: the form then posts to the same Server Action. */
export function ContactForm({ locale, texts, privacy, onSuccess }: Props) {
  const id = useId();
  const [resultWithoutScripts, formAction] = useActionState(submitInquiry, null);
  const [clientResult, setResult] = useState<InquiryResult | null>(null);
  const [pending, startTransition] = useTransition();
  const result = clientResult ?? resultWithoutScripts;

  const focus = (form: HTMLFormElement, field: InquiryField) =>
    (form.elements.namedItem(field) as HTMLElement).focus();

  function submit(event: FormEvent<HTMLFormElement>) {
    // Sending it ourselves keeps the fields filled in, even when the network fails.
    event.preventDefault();
    const form = event.currentTarget;
    const invalidFields = inquiryFields.filter(
      (field) => !(form.elements.namedItem(field) as HTMLInputElement).validity.valid,
    );
    if (invalidFields.length) {
      setResult({ status: "invalid", invalidFields });
      focus(form, invalidFields[0]);
      return;
    }
    startTransition(async () => {
      const response = await submitInquiry(null, new FormData(form)).catch(
        (): InquiryResult => ({ status: "failure" }),
      );
      setResult(response);
      if (response.status === "success") onSuccess?.();
      if (response.invalidFields) focus(form, response.invalidFields[0]);
    });
  }

  if (result?.status === "success") {
    return (
      <p className="form-success" role="status" tabIndex={-1} ref={(element) => element?.focus()}>
        {texts.success}
      </p>
    );
  }

  return (
    <form
      className="contact-form"
      action={formAction}
      onSubmit={submit}
      // The browser's own messages are only useful when scripts are disabled.
      ref={(form) => form?.setAttribute("novalidate", "")}
    >
      {inquiryFields.map((field) => {
        const { label, placeholder, error } = texts.fields[field];
        const invalid = result?.invalidFields?.includes(field);
        const props = {
          id: `${id}-${field}`,
          name: field,
          placeholder,
          defaultValue: result?.values?.[field],
          required: true,
          "aria-invalid": invalid,
          "aria-describedby": invalid ? `${id}-${field}-error` : undefined,
        };
        return (
          <div key={field} className="contents">
            <label htmlFor={props.id}>
              {label} <span aria-hidden="true">*</span>
            </label>
            {field === "message" ? (
              <textarea {...props} {...constraints.message} rows={4} />
            ) : (
              <input {...props} {...constraints[field]} />
            )}
            {invalid && (
              <p id={`${id}-${field}-error`} className="field-error">
                {error}
              </p>
            )}
          </div>
        );
      })}
      {/* Binding the language to the action instead makes the server loop without scripts. */}
      <input type="hidden" name="locale" value={locale} />
      <div className="trap" aria-hidden="true">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <p className="form-privacy">
        {texts.privacy} <a href={privacy.href}>{privacy.title}</a>
      </p>
      {(result?.status === "failure" || result?.status === "too-many") && (
        <p className="form-error" role="alert">
          {result.status === "failure" ? texts.failure : texts.tooMany}
        </p>
      )}
      <button type="submit" className="button" disabled={pending}>
        {pending ? texts.pending : texts.submit}
        <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
