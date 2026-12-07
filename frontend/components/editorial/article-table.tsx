import type { RichText as Runs } from "@/lib/editorial-types";
import { RichText } from "./rich-text";

/** Data table in a focusable scrolling region, so wide tables never widen the page. */
export function ArticleTable({ caption, headerRow, rows, label }: { caption: string; headerRow: boolean; rows: Runs[][]; label: string }) {
  const [head, ...body] = headerRow ? rows : [undefined, ...rows];
  return <div className="article-table" role="region" tabIndex={0} aria-label={caption || label}>
    <table>
      {caption && <caption>{caption}</caption>}
      {/* An empty header cell names no column: it stays a plain cell. */}
      {head && <thead><tr>{head.map((cell, index) => cell.some(run => run.text.trim())
        ? <th key={index} scope="col"><RichText runs={cell} /></th> : <td key={index} />)}</tr></thead>}
      <tbody>{body.map((row, rowIndex) => <tr key={rowIndex}>{row!.map((cell, index) =>
        <td key={index}><RichText runs={cell} /></td>)}</tr>)}</tbody>
    </table>
  </div>;
}
