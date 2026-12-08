import { jsonLd } from "@/lib/structured-data";

/** Structured data for search engines, rendered on the server with the page. */
export function StructuredData({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}
