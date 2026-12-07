import type { Metadata } from "next";
import { PageEffects } from "@/components/page-effects";
import { Approach } from "@/components/sections/approach";
import { Capabilities } from "@/components/sections/capabilities";
import { Contact } from "@/components/sections/contact";
import { Opening } from "@/components/sections/opening";
import { Why } from "@/components/sections/why";
import { Work } from "@/components/sections/work";
import { SitePage } from "@/components/site-page";
import { getContent } from "@/content";
import { alternates } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { alternates: alternates(locale, { fr: "", en: "" }) };
}

export default function HomePage() {
  return (
    <SitePage headerTheme="dark">
      <Opening />
      <Capabilities />
      <Why />
      <Work />
      <Approach />
      <Contact />
      <PageEffects />
    </SitePage>
  );
}
