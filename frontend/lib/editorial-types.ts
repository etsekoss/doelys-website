import type { Locale } from "./locales";

/** Inline formatting of a text run: stored as data and never interpreted as HTML. */
export type TextRun = { text: string; bold?: boolean; italic?: boolean; code?: boolean; href?: string | null };
export type RichText = TextRun[];
export type EditorialBlock =
  | { type: "paragraph"; content: RichText }
  | { type: "heading"; text: string; level: 2 | 3 }
  | { type: "list"; items: RichText[]; ordered: boolean }
  | { type: "quote"; content: RichText; attribution: string }
  | { type: "link"; text: string; url: string }
  | { type: "image"; media_id: string; alt: string; caption: string }
  | { type: "code"; code: string; language: string }
  | { type: "table"; caption: string; header_row: boolean; rows: RichText[][] };
export type EditorialDraft = {
  title: string; slug: string; description: string; author_id: string | null; category_id: string | null;
  cover_media_id: string | null; cover_alt: string; seo_title: string; seo_description: string; blocks: EditorialBlock[];
};
export type AuthorKind = "person" | "organization";
export type EditorialAuthor = { id: string; name: string; kind: AuthorKind; bio_fr: string; bio_en: string; revision: number; usage: number };
export type EditorialCategory = { id: string; name_fr: string; slug_fr: string; name_en: string; slug_en: string | null; revision: number; usage: number };
export type EditorialMedia = { id: string; label: string; width: number; height: number; size: number; created_at: string };
export type EditorialImage = Pick<EditorialMedia, "id" | "width" | "height">;
export type PublicationStatus = "draft" | "published" | "changed" | "archived";
export type Translation = {
  locale: Locale; revision: number; status: PublicationStatus; draft: EditorialDraft; published_slug: string | null;
  published_at: string | null; updated_at: string; featured: boolean;
};
export type PublicationInfo = {
  id: string; created_at: string; archived_at: string | null; translations: Translation[]; redirects: { locale: Locale; slug: string }[];
};
export type TranslationSummary = Omit<Translation, "draft"> & { title: string; category_id: string | null };
export type PublicationSummary = { id: string; created_at: string; archived_at: string | null; redirects: number; translations: TranslationSummary[] };
export type PublicationPage = { items: PublicationSummary[]; total: number; page: number; page_size: number };
export type PublicAuthor = { id: string; name: string; bio: string; kind: AuthorKind };
export type ArticleCard = {
  id: string; locale: Locale; title: string; slug: string; description: string;
  author: PublicAuthor | null;
  category: { id: string; name: string; slug: string } | null;
  cover: EditorialImage | null; cover_alt: string; published_at: string | null; featured: boolean;
};
export type Article = ArticleCard & { seo_title: string; seo_description: string; blocks: EditorialBlock[]; images: EditorialImage[]; updated_at: string; translations: Partial<Record<Locale, string>> };
export type ArticlePage = { items: ArticleCard[]; total: number; page: number; page_size: number; categories: NonNullable<Article["category"]>[] };
export type SitemapEntry = { id: string; locale: Locale; slug: string; updated_at: string };
export const editorialSlug = (value: string) => value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
export { editorialId, plainText, safeHref, slugFromTitle } from "./editorial-document";
/** Images are always served through Next.js routes: the browser never calls the API. */
export const publicImageSrc = (locale: Locale, id: string) => `/${locale}/publications/media/${id}`;
export const privateImageSrc = (locale: Locale, id: string) => `/${locale}/admin/editorial/media/${id}`;
export const editorialDate = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
  dateStyle: "long", timeZone: "Europe/Paris",
}).format(new Date(iso));
export const emptyDraft: EditorialDraft = { title: "", slug: "", description: "", author_id: null, category_id: null, cover_media_id: null, cover_alt: "", seo_title: "", seo_description: "", blocks: [] };
