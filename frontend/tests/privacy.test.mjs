import assert from "node:assert/strict";
import { test } from "node:test";
import { fr } from "../content/fr.ts";
import { en } from "../content/en.ts";

test("legal versions cover the supplied sections without public development notices", () => {
  assert.equal(fr.legal.privacy.contact, en.legal.privacy.contact);
  assert.equal(fr.legal.privacy.contact, "privacy@doelys.com");
  assert.equal(fr.legal.privacy.sections.length, en.legal.privacy.sections.length);
  for (const content of [fr, en]) {
    assert.equal(content.legal.notice.sections.length, 7);
    assert.equal(content.legal.privacy.sections.length, 13);
    assert.equal(content.legal.privacy.introduction.length, 2);
    const text = JSON.stringify(content.legal);
    assert.doesNotMatch(text, /À compléter|Version de travail|Reste à valider|To be completed|Working draft|Pending approval|[�]/i);
    for (const topic of [/DOELYS/, /OVH SAS/, /424 761 419/, /Resend/, /Plus Five Five, Inc\./]) assert.match(text, topic);
    const retention = content.legal.privacy.sections[5].table;
    assert.equal(retention.headers.length, 2);
    assert.equal(retention.rows.length, 8);
    assert.ok(retention.rows.every(row => row.length === 2 && row.every(cell => cell.trim())));
    assert.deepEqual(retention.rows.map(row => /\d+/.exec(row[1])?.[0] ?? "active"), ["12", "30", "active", "12", "30", "12", "7", "90"]);
    assert.equal(content.legal.privacy.sections[2].subsections.length, 4);
    assert.equal(content.legal.privacy.sections[7].subsections.length, 2);
    assert.equal(content.legal.privacy.sections[3].items.length, 7);
    assert.equal(content.legal.privacy.sections[10].items.length, 7);
  }
});

