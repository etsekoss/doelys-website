import assert from "node:assert/strict";
import { test } from "node:test";
import { instantToParis, parisToInstant } from "../lib/newsletter-types.ts";

test("a Paris date and time becomes the exact instant, in winter and in summer", () => {
  assert.equal(parisToInstant("2026-12-24T09:30")?.toISOString(), "2026-12-24T08:30:00.000Z");
  assert.equal(parisToInstant("2027-07-14T09:30")?.toISOString(), "2027-07-14T07:30:00.000Z");
});

test("an instant is shown back in Paris time", () => {
  for (const value of ["2026-12-24T09:30", "2027-07-14T18:05", "2026-10-25T02:30"]) {
    assert.equal(instantToParis(parisToInstant(value)), value);
  }
});

test("a time skipped by the spring change moves forward to the summer hour", () => {
  const instant = parisToInstant("2027-03-28T02:30");
  assert.equal(instant?.toISOString(), "2027-03-28T01:30:00.000Z");
  assert.equal(instantToParis(instant), "2027-03-28T03:30");
});

test("values that are not a datetime-local field are refused", () => {
  for (const value of ["", "2026-12-24", "2026-12-24 09:30", "2026-12-24T09:30:00Z", "demain"]) {
    assert.equal(parisToInstant(value), null);
  }
});
