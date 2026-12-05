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
