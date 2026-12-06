import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { getContent } from "@/content";
import { locales } from "@/lib/locales";
import { siteUrl } from "@/lib/site";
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
    title: { default: metadata.title, template: "%s — DOELYS" },
    description: metadata.description,
    openGraph: { type: "website", siteName: "DOELYS", locale },
    twitter: { card: "summary_large_image" },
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
