import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blocksToDoc, docToBlocks, publicationIssues, runsOf, safeHref, slugFromTitle,
} from "../lib/editorial-document.ts";

const image = "0b8f6a52-6f0e-4c39-9d3e-0f5c2a7d1e4b";
const draft = {
  title: "Titre", slug: "titre", description: "Chapeau", author_id: "a", category_id: "c",
  cover_media_id: image, cover_alt: "Couverture", seo_title: "", seo_description: "",
  blocks: [{ type: "paragraph", content: [{ text: "Texte" }] }],
};

test("every supported block survives a round trip through the editor document", () => {
  const blocks = [
    { type: "paragraph", content: [{ text: "Du " }, { text: "gras", bold: true }, { text: " et " },
      { text: "un lien", href: "https://example.com/page?x=1" }, { text: " vers " }, { text: "/fr/contact", code: true, href: "/fr/contact" }] },
    { type: "heading", level: 2, text: "Section" },
    { type: "heading", level: 3, text: "Sous-section" },
    { type: "list", ordered: true, items: [[{ text: "Un", italic: true }], [{ text: "Deux" }]] },
    { type: "quote", content: [{ text: "Une citation" }], attribution: "Source" },
    { type: "image", media_id: image, alt: "Schéma", caption: "Légende" },
    { type: "code", code: "SELECT 1;\n", language: "sql" },
    { type: "table", caption: "Comparaison", header_row: true, rows: [
      [[{ text: "Outil" }], [{ text: "Usage" }]],
      [[{ text: "dbt" }], [{ text: "Transformation", bold: true }]],
    ] },
  ];
  assert.deepEqual(docToBlocks(blocksToDoc(blocks)), blocks);
});

test("line breaks inside a paragraph become hard breaks and back", () => {
  const blocks = [{ type: "paragraph", content: [{ text: "Ligne 1\nLigne 2" }] }];
  const doc = blocksToDoc(blocks);
  assert.deepEqual(doc.content[0].content.map(node => node.type), ["text", "hardBreak", "text"]);
  assert.deepEqual(docToBlocks(doc), blocks);
});

test("unsafe link targets are never kept", () => {
  for (const href of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>", "//evil.example",
    "/\\evil.example", "http://user:secret@example.com", "vbscript:msgbox", "https://exa mple.com", " https://example.com"]) {
    assert.equal(safeHref(href), null, href);
    const doc = blocksToDoc([{ type: "paragraph", content: [{ text: "lien", href }] }]);
    assert.equal(doc.content[0].content[0].marks, undefined, href);
    const pasted = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "lien", marks: [{ type: "link", attrs: { href } }] }] }] };
    assert.deepEqual(docToBlocks(pasted), [{ type: "paragraph", content: [{ text: "lien" }] }], href);
  }
  assert.equal(safeHref("https://example.com/a?b=c#d"), "https://example.com/a?b=c#d");
  assert.equal(safeHref("/fr/publications"), "/fr/publications");
});

test("unknown nodes and marks from pasted content are dropped", () => {
  const doc = { type: "doc", content: [
    { type: "script", content: [{ type: "text", text: "alert(1)" }] },
    { type: "paragraph", content: [{ type: "text", text: "Texte", marks: [{ type: "underline" }, { type: "textStyle", attrs: { color: "red" } }] }] },
    { type: "editorialImage", attrs: { mediaId: "https://evil.example/x.png", alt: "x" } },
    { type: "image", attrs: { src: "data:image/png;base64,AAAA" } },
  ] };
  assert.deepEqual(docToBlocks(doc), [{ type: "paragraph", content: [{ text: "Texte" }] }]);
});

test("lot 3 standalone links become linked paragraphs", () => {
  const doc = blocksToDoc([{ type: "link", text: "Voir", url: "https://example.com" }]);
  assert.deepEqual(docToBlocks(doc), [{ type: "paragraph", content: [{ text: "Voir", href: "https://example.com" }] }]);
});

test("nested lists are flattened into one level", () => {
  const item = (text, nested) => ({ type: "listItem", content: [
    { type: "paragraph", content: [{ type: "text", text }] }, ...(nested ? [nested] : []),
  ] });
  const doc = { type: "doc", content: [{ type: "bulletList", content: [
    item("Un", { type: "orderedList", content: [item("Un.a"), item("Un.b")] }), item("Deux"),
  ] }] };
  assert.deepEqual(docToBlocks(doc), [{ type: "list", ordered: false, items: [
    [{ text: "Un" }], [{ text: "Un.a" }], [{ text: "Un.b" }], [{ text: "Deux" }],
  ] }]);
});

test("tables are made rectangular and merged cells are expanded", () => {
  const cell = (type, text, attrs) => ({ type, ...(attrs ? { attrs } : {}), content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] });
  const doc = { type: "doc", content: [{ type: "table", attrs: { caption: " Résultats " }, content: [
    { type: "tableRow", content: [cell("tableHeader", "A", { colspan: 2 }), cell("tableHeader", "B")] },
    { type: "tableRow", content: [cell("tableCell", "1")] },
  ] }] };
  assert.deepEqual(docToBlocks(doc), [{ type: "table", caption: "Résultats", header_row: true, rows: [
    [[{ text: "A" }], [], [{ text: "B" }]],
    [[{ text: "1" }], [], []],
  ] }]);
});

test("empty blocks are not stored", () => {
  const doc = { type: "doc", content: [
    { type: "paragraph" }, { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "   " }] },
    { type: "codeBlock", attrs: { language: "sql" }, content: [{ type: "text", text: "\n" }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] },
  ] };
  assert.deepEqual(docToBlocks(doc), []);
});

test("adjacent runs with the same formatting are merged", () => {
  assert.deepEqual(runsOf([
    { type: "text", text: "a", marks: [{ type: "bold" }] }, { type: "text", text: "b", marks: [{ type: "bold" }] }, { type: "text", text: "c" },
  ]), [{ text: "ab", bold: true }, { text: "c" }]);
});

test("code block languages are restricted to safe identifiers", () => {
  const doc = { type: "doc", content: [{ type: "codeBlock", attrs: { language: "js\" onload=\"x" }, content: [{ type: "text", text: "1" }] }] };
  assert.deepEqual(docToBlocks(doc), [{ type: "code", code: "1", language: "" }]);
});

test("addresses are proposed from titles", () => {
  assert.equal(slugFromTitle("L’ingénierie des données : état de l’art"), "l-ingenierie-des-donnees-etat-de-l-art");
  assert.equal(slugFromTitle("  Données & IA — 2026  "), "donnees-ia-2026");
  assert.equal(slugFromTitle("✨"), "");
  const long = slugFromTitle("mot ".repeat(60));
  assert.ok(long.length <= 100 && !long.endsWith("-"));
});

test("the publication checklist mirrors the API requirements", () => {
  const known = { media: new Set([image]), categoryTranslated: true };
  assert.deepEqual(publicationIssues(draft, known), []);
  const incomplete = { ...draft, title: " ", slug: "Bad Slug", cover_alt: "", category_id: "c",
    blocks: [{ type: "image", media_id: image, alt: " ", caption: "" }] };
  assert.deepEqual(publicationIssues(incomplete, { ...known, categoryTranslated: false }).map(issue => `${issue.field}:${issue.code}`), [
    "title:required", "slug:invalid", "category_id:untranslated", "cover_alt:required", "blocks.0.alt:required",
  ]);
  assert.deepEqual(publicationIssues({ ...draft, blocks: [] }, known).map(issue => issue.field), ["blocks"]);
});
