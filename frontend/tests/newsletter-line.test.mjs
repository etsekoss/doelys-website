import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeNewsletterLine } from "../lib/newsletter-line.ts";

test("normalizes pasted controls into word separators", () => {
  for (const control of ["\t", "\r", "\n", "\r\n", "\0", "\v", "\x7f", "\x85", "\u2028", "\u2029"])
    assert.equal(normalizeNewsletterLine(`Avant${control}après`), "Avant après");
});

test("preserves accents, ordinary spaces and legitimate Unicode without trimming", () => {
  const text = "  Évolution  des données — été 2026 : e\u0301, العربية, 中文, 👩‍💻  ";
  assert.equal(normalizeNewsletterLine(text), text);
});

test("accepts an empty preview and is idempotent", () => {
  assert.equal(normalizeNewsletterLine(""), "");
  const once = normalizeNewsletterLine("Une\t\r\nligne  conservée");
  assert.equal(normalizeNewsletterLine(once), once);
});
