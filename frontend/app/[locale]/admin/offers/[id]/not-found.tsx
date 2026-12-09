import { getContent } from "@/content";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { CareerError } from "@/components/admin/careers/error";
export default async function NotFound() {
  const { locale } = await getContent();
  return <CareerError status={404} locale={locale} texts={locale === "fr" ? careersFr : careersEn} />;
}
