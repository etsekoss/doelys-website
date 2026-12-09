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
    {
      stdio: ["ignore", "pipe", "inherit"],
      // This disposable server uses HTTP on loopback; never inherit a real API or site address.
      env: { ...process.env, SITE_URL: "http://localhost:3000", ADMIN_ALLOW_LOCAL_HTTP: "true",
        API_URL: "http://127.0.0.1:1", API_TOKEN: "test-only" },
    },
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

test("the build's indexing directives agree between headers, pages and robots.txt", async () => {
  const response = await fetch(`${baseUrl}/fr`);
  const html = await response.text();
  const robots = await (await fetch(`${baseUrl}/robots.txt`)).text();
  assert.match(robots, /Disallow: \/fr\/admin/);
  if (/noindex/.test(response.headers.get("x-robots-tag") ?? "")) {
    // Default build (SITE_INDEXING_ENABLED unset): nothing is indexed or announced.
    assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(robots, /Sitemap:/);
  } else {
    assert.doesNotMatch(html, /<meta name="robots"/);
    assert.match(robots, /Sitemap: .*\/sitemap\.xml/);
  }
  assert.doesNotMatch(robots, /Disallow: \/\s*$/m);
});

for (const [locale, title, ogLocale] of [
  ["fr", "DOELYS — Conseil et ingénierie des plateformes de données", "fr_FR"],
  ["en", "DOELYS — Data platform consulting and engineering", "en_US"],
]) {
  test(`the ${locale} home page carries its approved title, share preview and site identity`, async () => {
    const html = await (await fetch(`${baseUrl}/${locale}`)).text();
    assert.ok(html.includes(`<title>${title}</title>`));
    // Next.js writes the root address without its trailing slash: the same URL.
    assert.match(html, /<link rel="alternate" hrefLang="x-default" href="http:\/\/localhost:3000\/?"/);
    assert.ok(html.includes(`<meta property="og:locale" content="${ogLocale}"/>`));
    assert.match(html, /<meta property="og:url" content="http:\/\/localhost:3000\/(fr|en)"/);
    assert.match(html, /<meta property="og:image" content="http:\/\/localhost:3000\/_next\/static\/media\/doelys-share\.[^"]+\.png"/);
    const [, json] = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/);
    const types = JSON.parse(json)["@graph"].map(node => node["@type"]);
    assert.deepEqual(types, ["WebSite", "Organization"]);
  });
}

test("addresses without a language redirect by Accept-Language and say so to caches", async () => {
  const response = await fetch(`${baseUrl}/`, { redirect: "manual", headers: { "Accept-Language": "en-GB,en;q=0.9" } });
  assert.equal(response.status, 307);
  assert.match(response.headers.get("location"), /\/en$/);
  assert.match(response.headers.get("vary") ?? "", /Accept-Language/);
});

test("the sitemap announces the same language versions as the pages", async () => {
  const xml = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
  assert.match(xml, /<loc>http:\/\/localhost:3000\/fr<\/loc>[\s\S]*?hreflang="x-default"\s+href="http:\/\/localhost:3000\/"/);
  assert.match(xml, /<loc>http:\/\/localhost:3000\/en\/contact<\/loc>[\s\S]*?hreflang="x-default"\s+href="http:\/\/localhost:3000\/fr\/contact"/);
  assert.doesNotMatch(xml, /admin|newsletter|candidature|apply/);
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

for (const [locale, slug, heading, count] of [
  ["fr", "confidentialite", "Politique de confidentialité", 13],
  ["en", "privacy-policy", "Privacy policy", 13],
  ["fr", "mentions-legales", "Mentions légales", 7],
  ["en", "legal-notice", "Legal notice", 7],
]) {
  test(`serves the complete ${locale} legal page ${slug} without provisional notices`, async () => {
    const response = await fetch(`${baseUrl}/${locale}/${slug}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes(heading));
    assert.doesNotMatch(html, /Version de travail|Working draft|À compléter avant|To be completed before/);
    assert.match(html, /href="mailto:privacy@doelys\.com"/);
    assert.equal((html.match(/<h2>/g) ?? []).length, count);
    if (count === 13) {
      assert.match(html, /<table>/);
      assert.equal((html.match(/scope="row"/g) ?? []).length, 8);
    } else assert.match(html, /424 761 419/);
    assert.doesNotMatch(html, /Ce site n’utilise ni cookie|This site uses no cookies/);
  });
}
