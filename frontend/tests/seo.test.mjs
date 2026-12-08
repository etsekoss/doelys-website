import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { test } from "node:test";

// These helpers run without the Next.js bundler: resolve their extension-less relative imports.
const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.startsWith("file:")) {
    const target = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(target)) return nextResolve(target.href, context);
  }
  return nextResolve(specifier, context);
} });
const site = await import("../lib/site.ts");
const data = await import("../lib/structured-data.ts");
hooks.deregister();

test("the root address, which redirects by language, is the home page's default version", () => {
  assert.deepEqual(site.alternates("en", { fr: "", en: "" }), {
    canonical: "/en", languages: { fr: "/fr", en: "/en", "x-default": "/" },
  });
});

test("other pages offer French, the proxy's fallback, to visitors of other languages", () => {
  assert.deepEqual(site.alternates("fr", { fr: "/mentions-legales", en: "/legal-notice" }), {
    canonical: "/fr/mentions-legales", languages: { fr: "/fr/mentions-legales", en: "/en/legal-notice", "x-default": "/fr/mentions-legales" },
  });
  assert.equal(site.defaultLanguagePath("/fr/publications"), "/fr/publications");
});

test("structured data can never close its script element", () => {
  const serialized = data.jsonLd({ headline: "</script><script>alert(1)</script>" });
  assert.equal(serialized.includes("<"), false);
  assert.equal(JSON.parse(serialized).headline, "</script><script>alert(1)</script>");
});

test("the home graph declares only the site name and the visible presentation", () => {
  const graph = data.homeStructuredData("fr", "Une présentation visible.")["@graph"];
  const website = graph.find(node => node["@type"] === "WebSite");
  const organization = graph.find(node => node["@type"] === "Organization");
  assert.equal(website.name, "DOELYS");
  assert.equal(website.url, `${site.siteUrl}/`);
  assert.equal(website.inLanguage, "fr-FR");
  assert.deepEqual(website.publisher, { "@id": organization["@id"] });
  assert.equal(organization.description, "Une présentation visible.");
  // No unapproved logo, address or rating, and no profile while none is configured in the footer.
  for (const field of ["logo", "sameAs", "address", "aggregateRating", "alternateName"]) assert.equal(field in organization, false);
});

test("breadcrumbs number each step and use absolute addresses", () => {
  const trail = data.breadcrumbs([{ name: "DOELYS", path: "/en" }, { name: "Careers", path: "/en/careers" }]);
  assert.equal(trail["@type"], "BreadcrumbList");
  assert.deepEqual(trail.itemListElement.map(item => [item.position, item.name, item.item]),
    [[1, "DOELYS", `${site.siteUrl}/en`], [2, "Careers", `${site.siteUrl}/en/careers`]]);
});
