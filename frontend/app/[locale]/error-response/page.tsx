import type { Metadata } from "next";
import { getContent } from "@/content";
export { default } from "../not-found";

/** Internal production proxy fallback for Next's empty no-JavaScript notFound response. */
export async function generateMetadata(): Promise<Metadata> {
  const { notFound } = await getContent();
  return { title: notFound.title, description: notFound.text, robots: { index: false }, alternates: null };
}
