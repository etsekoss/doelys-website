import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";

// Node runs these server helpers without the Next.js bundler. Only its build-time marker is
// stubbed; the production build still checks the real server-only import boundary.
const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.startsWith("file:")) {
    const target = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(target)) return nextResolve(target.href, context);
  }
  return nextResolve(specifier, context);
} });
const { createInquiry } = await import("../lib/api.ts");
const { createSubscription, applyToken } = await import("../lib/newsletter-api.ts");
const { default: config } = await import("../next.config.ts");
hooks.deregister();
const marker = "synthetic-private-person@example.com";

test("an unexpected API response never copies untrusted fields into logs", async context => {
  const log = context.mock.method(console, "error", () => {});
  context.mock.method(globalThis, "fetch", async () => Response.json({ fields: [{ field: marker }] }, { status: 503 }));
  assert.deepEqual(await createInquiry({}, "192.0.2.1"), { status: "failure" });
  assert.equal(JSON.stringify(log.mock.calls.map(call => call.arguments)).includes(marker), false);
  assert.deepEqual(log.mock.calls[0].arguments, ["The API refused an inquiry:", 503]);
});

test("field validation still reaches the form without logging its payload", async context => {
  const log = context.mock.method(console, "error", () => {});
  context.mock.method(globalThis, "fetch", async () => Response.json({ fields: [{ field: "name" }] }, { status: 422 }));
  assert.deepEqual(await createInquiry({}, "192.0.2.1"), { status: "invalid", invalidFields: ["name"] });
  assert.equal(log.mock.calls.length, 0);
});

test("transport failures never log exception text, tokens or personal data", async context => {
  const log = context.mock.method(console, "error", () => {});
  context.mock.method(globalThis, "fetch", async () => { throw new Error(marker); });
  assert.deepEqual(await createInquiry({}, "192.0.2.1"), { status: "failure" });
  assert.deepEqual(await createSubscription(marker, "fr", "192.0.2.1"), { status: "failure" });
  assert.deepEqual(await applyToken("confirm", marker), { status: "failure" });
  assert.equal(log.mock.calls.length, 3);
  assert.equal(JSON.stringify(log.mock.calls.map(call => call.arguments)).includes(marker), false);
});

test("development request logs exclude private queries and personal newsletter links", () => {
  const ignores = config.logging.incomingRequests.ignore;
  for (const url of [
    `/fr/admin/newsletter?query=${marker}`, `/en/admin/applications?q=${marker}`,
    `/fr/newsletter/confirmation?token=${marker}`, `/fr/publications?q=${marker}`,
    "/en/newsletter/unsubscribe", "/fr/admin/login",
  ]) assert.equal(ignores.some(pattern => pattern.test(url)), true, url);
  assert.equal(ignores.some(pattern => pattern.test("/fr/publications")), false);
});
