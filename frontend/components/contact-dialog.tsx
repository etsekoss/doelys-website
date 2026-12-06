"use client";

import { type ComponentProps, useEffect, useRef, useState } from "react";
import { ContactForm } from "./contact-form";

type Props = Omit<ComponentProps<typeof ContactForm>, "onSuccess">;

/** Opens over the page for every link marked `data-contact`. Without scripts, they lead to the contact page. */
export function ContactDialog(props: Props) {
  const { texts } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const sent = useRef(false);
  const [formNumber, setFormNumber] = useState(0);

  useEffect(() => {
    const open = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[data-contact]");
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      ref.current?.showModal();
      ref.current?.querySelector<HTMLElement>("input[required]")?.focus();
    };
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);

  return (
    <dialog
      ref={ref}
      className="contact-dialog"
      aria-labelledby="dialog-title"
      onClick={(event) => event.target === ref.current && ref.current.close()}
      onClose={() => {
        // Start again with an empty form after a successful request.
        if (sent.current) setFormNumber(formNumber + 1);
        sent.current = false;
      }}
    >
      <div>
        <div className="dialog-head">
          <div>
            <span>DOELYS · CONTACT</span>
            <h2 id="dialog-title">{texts.title}</h2>
            <p>{texts.text}</p>
          </div>
          <button type="button" aria-label={texts.close} onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
        <ContactForm
          key={formNumber}
          {...props}
          onSuccess={() => {
            sent.current = true;
          }}
        />
      </div>
    </dialog>
  );
}
