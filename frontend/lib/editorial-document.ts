/**
 * Conversion between the stored DOELYS blocks and the editor document, plus the checks shared by
 * the editor and its tests. Pure functions only: this module imports types and nothing else, so
 * Node can test it directly.
 */
import type { EditorialBlock, EditorialDraft, RichText, TextRun } from "./editorial-types";

/** Structural subset of the editor JSON document (compatible with Tiptap's JSONContent). */
export type DocNode = {
  type?: string; attrs?: Record<string, unknown>; content?: DocNode[]; text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

export const limits = { blocks: 250, paragraph: 6000, listItem: 2000, listItems: 100, cell: 1000, rows: 30, columns: 8, runs: 400 } as const;

/** Only web and local addresses become links, even if a stored value bypassed validation. */
export const safeHref = (url: unknown): string | null =>
  typeof url === "string" && url.length <= 2000 &&
  /^(https?:\/\/[^\s\\/@?#]+(?:[/?#][^\s\\]*)?|\/(?![/\\])[^\s\\]*)$/i.test(url) ? url : null;
export const editorialId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const plainText = (runs: RichText) => runs.map(run => run.text).join("");
/** Address proposed from a title: lower case ASCII words joined by hyphens, at most 100 characters. */
export const slugFromTitle = (title: string) => title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’']/g, " ").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  .slice(0, 100).replace(/-+$/, "");
const codeLanguage = (value: unknown) => typeof value === "string" && /^[a-zA-Z0-9+#._-]{1,30}$/.test(value) ? value : "";
const text = (value: unknown) => typeof value === "string" ? value.replace(/\u0000/g, "") : "";

// Stored blocks -> editor document.

function inline(runs: RichText): DocNode[] {
  const nodes: DocNode[] = [];
  for (const run of runs) {
    const marks = [
      ...(run.bold ? [{ type: "bold" }] : []), ...(run.italic ? [{ type: "italic" }] : []),
      ...(run.code ? [{ type: "code" }] : []),
      ...(safeHref(run.href) ? [{ type: "link", attrs: { href: run.href } }] : []),
    ];
    run.text.split("\n").forEach((part, index) => {
      if (index > 0) nodes.push({ type: "hardBreak" });
      if (part) nodes.push({ type: "text", text: part, ...(marks.length ? { marks } : {}) });
    });
  }
  return nodes;
}
const paragraph = (runs: RichText): DocNode => {
  const content = inline(runs);
  return { type: "paragraph", ...(content.length ? { content } : {}) };
};

export function blocksToDoc(blocks: EditorialBlock[]): DocNode {
  const content = blocks.map((block): DocNode => {
    switch (block.type) {
      case "paragraph": return paragraph(block.content);
      case "heading": return { type: "heading", attrs: { level: block.level }, ...(block.text ? { content: [{ type: "text", text: block.text }] } : {}) };
      case "list": return { type: block.ordered ? "orderedList" : "bulletList", content: (block.items.length ? block.items : [[]])
        .map(item => ({ type: "listItem", content: [paragraph(item)] })) };
      case "quote": return { type: "blockquote", attrs: { attribution: block.attribution }, content: [paragraph(block.content)] };
      // Lot 3 standalone links become a linked paragraph.
      case "link": return paragraph([{ text: block.text || block.url, href: block.url }]);
      case "image": return { type: "editorialImage", attrs: { mediaId: block.media_id, alt: block.alt, caption: block.caption } };
      case "code": return { type: "codeBlock", attrs: { language: block.language || null }, ...(block.code ? { content: [{ type: "text", text: block.code }] } : {}) };
      case "table": return { type: "table", attrs: { caption: block.caption }, content: block.rows.map((row, index) => ({
        type: "tableRow", content: row.map(cell => ({ type: block.header_row && index === 0 ? "tableHeader" : "tableCell", content: [paragraph(cell)] })),
      })) };
    }
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

// Editor document -> stored blocks.

const sameFormat = (a: TextRun, b: TextRun) =>
  !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.code === !!b.code && (a.href ?? null) === (b.href ?? null);

/** Adjacent runs with the same formatting are merged, and empty runs dropped. */
function merge(runs: TextRun[]): RichText {
  const merged: TextRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = merged.at(-1);
    if (last && sameFormat(last, run)) last.text += run.text;
    else merged.push({ ...run });
  }
  return merged;
}

/** Inline nodes as compact runs; formatting is kept only for the supported marks. */
export function runsOf(nodes: DocNode[] = []): RichText {
  return merge(nodes.map(node => {
    if (node.type === "hardBreak") return { text: "\n" };
    if (node.type !== "text") return { text: plainText(runsOf(node.content)) };
    const run: TextRun = { text: text(node.text) };
    for (const mark of node.marks ?? []) {
      if (mark.type === "bold") run.bold = true;
      else if (mark.type === "italic") run.italic = true;
      else if (mark.type === "code") run.code = true;
      else if (mark.type === "link" && safeHref(mark.attrs?.href)) run.href = mark.attrs!.href as string;
    }
    return run;
  }));
}

/** Text blocks nested in a container, joined by line breaks. Nested lists are flattened into it. */
function containerRuns(nodes: DocNode[] = []): RichText {
  const parts = nodes.flatMap(node => node.type === "bulletList" || node.type === "orderedList"
    ? (node.content ?? []).map(item => containerRuns(item.content))
    : [runsOf(node.content)]).filter(runs => runs.length > 0);
  return merge(parts.flatMap((runs, index) => index ? [{ text: "\n" }, ...runs] : runs));
}

const blank = (runs: RichText) => !plainText(runs).trim();

export function docToBlocks(doc: DocNode): EditorialBlock[] {
  const blocks: EditorialBlock[] = [];
  for (const node of doc.content ?? []) {
    switch (node.type) {
      case "paragraph": {
        const content = runsOf(node.content);
        if (!blank(content)) blocks.push({ type: "paragraph", content });
        break;
      }
      case "heading": {
        const value = plainText(runsOf(node.content)).replace(/\s*\n\s*/g, " ").trim();
        if (value) blocks.push({ type: "heading", level: node.attrs?.level === 3 ? 3 : 2, text: value });
        break;
      }
      case "bulletList": case "orderedList": {
        const items = (node.content ?? []).flatMap(item => {
          const own = containerRuns((item.content ?? []).filter(child => child.type !== "bulletList" && child.type !== "orderedList"));
          const nested = (item.content ?? []).filter(child => child.type === "bulletList" || child.type === "orderedList")
            .flatMap(list => (list.content ?? []).map(child => containerRuns(child.content)));
          return [own, ...nested];
        }).filter(item => !blank(item));
        if (items.length) blocks.push({ type: "list", ordered: node.type === "orderedList", items });
        break;
      }
      case "blockquote": {
        const content = containerRuns(node.content), attribution = text(node.attrs?.attribution).trim();
        if (!blank(content) || attribution) blocks.push({ type: "quote", content, attribution });
        break;
      }
      case "codeBlock": {
        const code = text((node.content ?? []).map(child => child.text ?? "").join(""));
        if (code.trim()) blocks.push({ type: "code", code, language: codeLanguage(node.attrs?.language) });
        break;
      }
      case "editorialImage": {
        if (editorialId(node.attrs?.mediaId))
          blocks.push({ type: "image", media_id: node.attrs.mediaId as string, alt: text(node.attrs?.alt), caption: text(node.attrs?.caption) });
        break;
      }
      case "table": {
        const rows = (node.content ?? []).map(row => (row.content ?? []).flatMap(cell => {
          const span = Math.max(1, Math.min(limits.columns, Number(cell.attrs?.colspan) || 1));
          return [containerRuns(cell.content), ...Array.from({ length: span - 1 }, () => [] as RichText)];
        })).filter(row => row.length > 0);
        if (!rows.length) break;
        const width = Math.max(...rows.map(row => row.length));
        const first = node.content?.[0]?.content ?? [];
        blocks.push({
          type: "table", caption: text(node.attrs?.caption).trim(),
          header_row: first.length > 0 && first.every(cell => cell.type === "tableHeader"),
          rows: rows.map(row => [...row, ...Array.from({ length: width - row.length }, () => [] as RichText)]),
        });
        break;
      }
    }
  }
  return blocks;
}

// Checks shared by the editor and the publication dialog; the API remains the authority.

export type Issue = { field: string; code: "required" | "empty" | "tooLong" | "tooMany" | "invalid" | "untranslated" | "taken" };

/** Size limits that would make the API refuse a draft save. */
export function draftLimits(draft: EditorialDraft): Issue[] {
  const issues: Issue[] = [];
  if (draft.blocks.length > limits.blocks) issues.push({ field: "blocks", code: "tooMany" });
  draft.blocks.forEach((block, index) => {
    const field = `blocks.${index}`;
    if ((block.type === "paragraph" || block.type === "quote") && (plainText(block.content).length > limits.paragraph || block.content.length > limits.runs))
      issues.push({ field, code: "tooLong" });
    if (block.type === "list" && (block.items.length > limits.listItems || block.items.some(item => plainText(item).length > limits.listItem)))
      issues.push({ field, code: "tooLong" });
    if (block.type === "table" && (block.rows.length > limits.rows || block.rows.some(row => row.length > limits.columns)))
      issues.push({ field, code: "tooMany" });
    if (block.type === "table" && block.rows.some(row => row.some(cell => plainText(cell).length > limits.cell)))
      issues.push({ field, code: "tooLong" });
    if (block.type === "heading" && block.text.length > 300) issues.push({ field, code: "tooLong" });
    if (block.type === "code" && block.code.length > 20000) issues.push({ field, code: "tooLong" });
  });
  return issues;
}

/** Fields a publication requires, mirroring the API completeness check. */
export function publicationIssues(draft: EditorialDraft, known: { media: Set<string>; categoryTranslated: boolean }): Issue[] {
  const issues: Issue[] = [];
  const required = (field: string, missing: boolean) => { if (missing) issues.push({ field, code: "required" }); };
  required("title", !draft.title.trim());
  required("slug", !draft.slug);
  if (draft.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)) issues.push({ field: "slug", code: "invalid" });
  required("description", !draft.description.trim());
  required("author_id", !draft.author_id);
  required("category_id", !draft.category_id);
  if (draft.category_id && !known.categoryTranslated) issues.push({ field: "category_id", code: "untranslated" });
  required("cover_media_id", !draft.cover_media_id || !known.media.has(draft.cover_media_id));
  required("cover_alt", !draft.cover_alt.trim());
  required("blocks", !draft.blocks.length);
  draft.blocks.forEach((block, index) => {
    if (block.type === "image") {
      required(`blocks.${index}.media_id`, !known.media.has(block.media_id));
      required(`blocks.${index}.alt`, !block.alt.trim());
    }
  });
  return [...issues, ...draftLimits(draft)];
}
