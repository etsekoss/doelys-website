import assert from "node:assert/strict";
import { test } from "node:test";
import { apiErrorDetail } from "../lib/api-errors.ts";

test("keeps documented errors while discarding unexpected personal fields", async () => {
  assert.deepEqual(await apiErrorDetail(Response.json({ code:"validation_error", email:"private@example.com", fields:[
    { field:"title", code:"required", value:"private@example.com" }, null, "invalid", { field:1, code:"invalid" }, {field:"name"},
  ] })), {code:"validation_error",fields:[{field:"title",code:"required"}]});
});

for (const value of [null, [], "upstream unavailable", 42]) {
  test(`tolerates malformed JSON errors: ${JSON.stringify(value)}`, async () => {
    assert.deepEqual(await apiErrorDetail(Response.json(value)), {});
  });
}

test("tolerates a non-JSON gateway error", async () => {
  assert.deepEqual(await apiErrorDetail(new Response("<h1>Gateway unavailable</h1>", {status:503})), {});
});

test("preserves each caller's field limit", async () => {
  const fields = Array.from({length:110},(_,i)=>({field:`field${i}`,code:"invalid"}));
  assert.equal((await apiErrorDetail(Response.json({fields}))).fields.length,50);
  assert.equal((await apiErrorDetail(Response.json({fields}),100)).fields.length,100);
});
