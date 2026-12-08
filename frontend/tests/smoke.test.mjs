// Starts the production build and checks that it serves a page.
// Run `npm run build` first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";

let server;
let baseUrl;

before(async () => {
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--port", "0"],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  baseUrl = await new Promise((resolve, reject) => {
    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
      const url = output.match(/http:\/\/localhost:\d+/);
      if (url && output.includes("Ready")) resolve(url[0]);
    });
    server.on("exit", () => reject(new Error(`next start failed:\n${output}`)));
  });
});

after(() => server.kill());

test("serves the home page", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<html/);
});

test("production responses keep the existing CSP, clickjacking and MIME protections", async () => {
  const response = await fetch(`${baseUrl}/fr`);
  const csp = response.headers.get("content-security-policy");
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
});

test("anonymous administration and newsletter-token pages are never cached", async () => {
  const admin = await fetch(`${baseUrl}/fr/admin`, { redirect: "manual" });
  assert.equal(admin.status, 307);
  assert.match(admin.headers.get("cache-control"), /no-store/);
  const tokenPage = await fetch(`${baseUrl}/fr/newsletter/confirmation?token=${"a".repeat(43)}`);
  assert.equal(tokenPage.status, 200);
  assert.match(tokenPage.headers.get("cache-control"), /no-store/);
  assert.equal(tokenPage.headers.get("referrer-policy"), "no-referrer");
  assert.match(tokenPage.headers.get("x-robots-tag"), /noindex/);
});
