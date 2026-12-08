import assert from "node:assert/strict";
import { test } from "node:test";
import { fr } from "../content/fr.ts";
import { en } from "../content/en.ts";

test("privacy versions have equivalent coverage, explicit gaps and the same rights contact", () => {
  assert.equal(fr.legal.privacy.contact, en.legal.privacy.contact);
  assert.equal(fr.legal.privacy.contact, "privacy@doelys.com");
  assert.equal(fr.legal.privacy.sections.length, en.legal.privacy.sections.length);
  for (const content of [fr, en]) {
    assert.equal(content.legal.privacy.sections.length, 10);
    assert.ok(content.legal.privacy.sections.every(section => section.text.trim().length > 0));
    for (const section of content.legal.privacy.sections) assert.doesNotMatch(section.title + section.text, /[?�]/);
    const text = content.legal.privacy.sections.map(section => section.text).join(" ");
    for (const topic of [/DOELYS/, /CV/, /IPDCP/, /2019-014/, /Resend/, /CSRF/, /30/, /90/, /24/, /48/, /12/, /7/]) assert.match(text, topic);
    assert.match(text, /validation|approval/);
  }
});

