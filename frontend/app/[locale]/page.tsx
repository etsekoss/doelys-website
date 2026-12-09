import type { Metadata } from "next";
import { PageEffects } from "@/components/page-effects";
import { Approach } from "@/components/sections/approach";
import { Capabilities } from "@/components/sections/capabilities";
import { Contact } from "@/components/sections/contact";
import { Opening } from "@/components/sections/opening";
import { Why } from "@/components/sections/why";
import { Work } from "@/components/sections/work";
import { SitePage } from "@/components/site-page";
import { StructuredData } from "@/components/structured-data";
import { getContent } from "@/content";
import { pageOpenGraph } from "@/lib/metadata";
import { alternates } from "@/lib/site";
import { homeStructuredData } from "@/lib/structured-data";

const paths = { fr: "", en: "" };

/** The title is the layout's default: the home page's approved search title. */
export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { alternates: alternates(locale, paths), openGraph: pageOpenGraph(locale, paths) };
}

export default async function HomePage() {
  const { locale, why } = await getContent();
  return (
    <SitePage headerTheme="dark">
      <StructuredData data={homeStructuredData(locale, why.paragraphs[0])} />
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
