import Image from "next/image";
import type { EditorialContent } from "@/content/editorial-fr";
import { editorialDate, publicImageSrc, type ArticleCard } from "@/lib/editorial-types";
import { publicationPath } from "@/lib/navigation";

/** One published entry of the index; the title link covers the whole card. */
export function PublicationCard({ article, texts, level = 2, featured = false }: {
  article: ArticleCard; texts: EditorialContent; level?: 2 | 3; featured?: boolean;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return <article className={featured ? "publication-card publication-featured" : "publication-card"}>
    {article.cover && <Image className="publication-cover" src={publicImageSrc(article.locale, article.cover.id)}
      alt={article.cover_alt} width={article.cover.width} height={article.cover.height} unoptimized />}
    <div className="publication-card-text">
      <p className="publication-kicker">
        {featured && <span className="publication-badge">{texts.featuredLabel}</span>}
        {article.category && <span>{article.category.name}</span>}
      </p>
      <Heading><a href={publicationPath(article.locale, article.slug)}>{article.title}</a></Heading>
      <p className="publication-description">{article.description}</p>
      <p className="publication-meta">
        {article.published_at && <time dateTime={article.published_at}>{editorialDate(article.locale, article.published_at)}</time>}
        {article.author && <span>{texts.by} {article.author.name}</span>}
      </p>
    </div>
  </article>;
}
