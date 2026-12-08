import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { getContent } from "@/content";
import { locales } from "@/lib/locales";
import { defaultShareImage, openGraphLocales } from "@/lib/metadata";
import { indexingEnabled, siteName, siteUrl } from "@/lib/site";
import "../globals.css";

const jakarta = localFont({
  src: "../fonts/plus-jakarta-sans.woff2",
  weight: "200 800",
  variable: "--font-jakarta",
});

export const viewport: Viewport = { themeColor: "#071321", colorScheme: "light" };

export async function generateMetadata(): Promise<Metadata> {
  const { locale, metadata } = await getContent();
  return {
    metadataBase: new URL(siteUrl),
    title: { default: metadata.title, template: `%s — ${siteName}` },
    description: metadata.description,
    applicationName: siteName,
    openGraph: { type: "website", siteName, locale: openGraphLocales[locale], images: [defaultShareImage] },
    twitter: { card: "summary_large_image" },
    // Outside the public production build, nothing is indexed (see lib/site.ts).
    ...(indexingEnabled ? {} : { robots: { index: false, follow: false } }),
  };
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const { locale } = await getContent();
  return (
    <html lang={locale} className={jakarta.variable} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
