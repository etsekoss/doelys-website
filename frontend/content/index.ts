import { locale } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/locales";
import { en } from "./en";
import { fr } from "./fr";

export type { Content } from "./fr";

export const contents = { fr, en };

/** Texts of the current page's language, for Server Components. */
export async function getContent() {
  const current = await locale();
  if (!isLocale(current)) notFound();
  return contents[current];
}
