import Image from "next/image";
import type { EditorialContent } from "@/content/editorial-fr";
import { safeHref, type EditorialBlock, type EditorialImage } from "@/lib/editorial-types";
import { ArticleTable } from "./article-table";
import { CodeBlock } from "./code-block";
import { RichText } from "./rich-text";

/** Stable anchors for second-level headings, shared by the outline and the article body. */
export function headingAnchors(blocks: EditorialBlock[]) {
  const used = new Map<string, number>();
  return blocks.map(block => {
    if (block.type !== "heading" || block.level !== 2) return null;
    const base = block.text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return count ? `${base}-${count + 1}` : base;
  });
}

/** Validated blocks rendered as React elements: React escapes every value and no HTML is interpreted. */
export function ArticleBlocks({ blocks, images, imageSrc, texts }: {
  blocks: EditorialBlock[]; images: EditorialImage[]; imageSrc: (id: string) => string; texts: EditorialContent;
}) {
  const sizes = new Map(images.map(image => [image.id, image]));
  const anchors = headingAnchors(blocks);
  return <div className="article-body">{blocks.map((block, index) => {
    switch (block.type) {
      case "paragraph": return <p key={index}><RichText runs={block.content} /></p>;
      case "heading": return block.level === 3 ? <h3 key={index}>{block.text}</h3> : <h2 key={index} id={anchors[index]!}>{block.text}</h2>;
      case "list": {
        const items = block.items.map((item, position) => <li key={position}><RichText runs={item} /></li>);
        return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
      }
      case "quote": return <figure key={index} className="article-quote">
        <blockquote><p><RichText runs={block.content} /></p></blockquote>{block.attribution && <figcaption>{block.attribution}</figcaption>}
      </figure>;
      case "link": {
        const href = safeHref(block.url);
        return <p key={index} className="article-link">{href
          ? <a href={href} {...(href.startsWith("/") ? {} : { rel: "noopener noreferrer" })}>{block.text}</a>
          : block.text}</p>;
      }
      case "image": {
        const image = sizes.get(block.media_id);
        return image ? <figure key={index} className="article-figure">
          <Image src={imageSrc(image.id)} alt={block.alt} width={image.width} height={image.height} unoptimized />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure> : null;
      }
      case "code": return <CodeBlock key={index} code={block.code} language={block.language} label={texts.codeRegion} />;
      case "table": return <ArticleTable key={index} caption={block.caption} headerRow={block.header_row} rows={block.rows} label={texts.tableRegion} />;
    }
  })}</div>;
}
