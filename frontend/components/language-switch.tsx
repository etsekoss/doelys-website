import type { Content } from "@/content";
import { Icon } from "./icon";

/** The same page in the other language, or its closest translated page. */
export type LanguageTarget = Content["otherLanguage"] & { href: string; lang: string };

/** Drawn like the administration's language control: globe, code of the other language, thin border. */
export function LanguageSwitch({ target, className }: { target: LanguageTarget; className?: string }) {
  return (
    <a className={className ? `language-switch ${className}` : "language-switch"} href={target.href}
      hrefLang={target.lang} lang={target.lang} title={target.name}>
      <Icon name="globe" />{target.label}
    </a>
  );
}
