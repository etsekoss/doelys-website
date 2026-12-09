import Image from "next/image";
import type { EditorialContent } from "@/content/editorial-fr";
import { editorialDate, type Article } from "@/lib/editorial-types";
import { publicationPath } from "@/lib/navigation";
import { ArticleBlocks, headingAnchors } from "./article-blocks";

/** Long articles get an outline: from three second-level headings onward. */
const outlineThreshold = 3;

/** Full article, shared by the public page and the private preview. */
export function ArticleView({ article, texts, imageSrc, back }: {
  article: Article; texts: EditorialContent; imageSrc: (id: string) => string; back?: { href: string; label: string };
}) {
  const { locale, author, category, cover, published_at: published, updated_at: updated } = article;
  const day = (iso: string) => iso.slice(0, 10);
  const anchors = headingAnchors(article.blocks);
  const outline = article.blocks.flatMap((block, index) =>
    block.type === "heading" && anchors[index] ? [{ id: anchors[index], text: block.text }] : []);
  const organization = author?.kind === "organization";
  return <article className="article-page" data-section="light" lang={locale}>
    <header className="wrap article-header">
      {back && <a className="article-back" href={back.href}><span aria-hidden="true">←</span> {back.label}</a>}
      {category && <p className="article-category">
        <a href={`${publicationPath(locale)}?category=${encodeURIComponent(category.slug)}`}>{category.name}</a></p>}
      <h1 className="section-title">{article.title}</h1>
      {article.description && <p className="article-lead">{article.description}</p>}
      <p className="article-meta">
        {author && <span>{texts.by} {author.name}</span>}
        {published && <span>{texts.date} <time dateTime={published}>{editorialDate(locale, published)}</time></span>}
        {published && day(updated) !== day(published) &&
          <span>{texts.updated} <time dateTime={updated}>{editorialDate(locale, updated)}</time></span>}
      </p>
    </header>
    {cover && <figure className="wrap article-cover">
      <Image src={imageSrc(cover.id)} alt={article.cover_alt} width={cover.width} height={cover.height} unoptimized priority />
    </figure>}
    <div className="wrap article-content">
      {outline.length >= outlineThreshold && <nav className="article-outline" aria-labelledby="article-outline-title">
        <h2 id="article-outline-title">{texts.outline}</h2>
        <ol>{outline.map(item => <li key={item.id}><a href={`#${item.id}`}>{item.text}</a></li>)}</ol>
      </nav>}
      <ArticleBlocks blocks={article.blocks} images={article.images} imageSrc={imageSrc} texts={texts} />
      {author?.bio && <aside className={organization ? "article-author is-organization" : "article-author"} aria-labelledby="article-author-title">
        <h2 id="article-author-title">{organization ? texts.aboutOrganization : texts.aboutAuthor}</h2>
        <p><strong>{author.name}</strong></p>
        <p>{author.bio}</p>
      </aside>}
    </div>
  </article>;
}
