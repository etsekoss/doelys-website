import { getContent } from "@/content";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { NewsletterError } from "@/components/admin/newsletter/newsletter-error";

/** Missing or deleted campaign: rendered with a 404 status. */
export default async function CampaignNotFound() {
  const { locale } = await getContent();
  return <NewsletterError status={404} texts={(locale === "fr" ? newsletterFr : newsletterEn).admin} locale={locale}
    retry={`/${locale}/admin/newsletter/campaigns`} />;
}
