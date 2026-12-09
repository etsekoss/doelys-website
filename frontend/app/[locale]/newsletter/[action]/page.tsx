import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsletterTokenForm } from "@/components/newsletter-token-form";
import { SitePage } from "@/components/site-page";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { isLocale } from "@/lib/locales";
import { isNewsletterToken, newsletterPages } from "@/lib/newsletter";
import type { TokenResult } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/newsletter/[action]">;

async function page({ params }: Pick<Props, "params">) {
  const { locale, action } = await params;
  if (!isLocale(locale) || !Object.hasOwn(newsletterPages[locale], action)) notFound();
  const texts = (locale === "fr" ? newsletterFr : newsletterEn).pages;
  return { locale, kind: newsletterPages[locale][action], texts };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, texts } = await page({ params });
  // The address carries a personal token: never indexed, never followed.
  return { title: texts[kind].title, robots: { index: false, follow: false } };
}

export default async function NewsletterTokenPage({ params, searchParams }: Props) {
  const { locale, kind, texts } = await page({ params });
  const { token, result: notice } = await searchParams;
  // A result is a display-only notice after POST, never an action on a GET or proof of consent.
  const status = notice === "invalid" || notice === "failure" ||
    (kind === "confirm" && notice === "confirmed") || (kind === "unsubscribe" && notice === "unsubscribed") ? notice : null;
  const result: TokenResult | null = status ? { status } : null;
  return (
    // The other language opens its home page: the token never travels in another link.
    <SitePage>
      <section className="simple-page" data-section="light">
        <div className="wrap">
          <h1 className="section-title">{texts[kind].title}</h1>
          {result || isNewsletterToken(token) ? (
            <>
              <p>{texts[kind].text}</p>
              <NewsletterTokenForm kind={kind} token={isNewsletterToken(token) ? token : ""} texts={texts}
                home={`/${locale}`} locale={locale} initialResult={result} />
            </>
          ) : (
            <>
              <p className="form-error" role="alert">{texts.invalid}</p>
              <a className="button bg-navy text-white" href={`/${locale}`}>{texts.home}</a>
            </>
          )}
        </div>
      </section>
    </SitePage>
  );
}
