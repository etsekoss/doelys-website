import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Only the public production build may be indexed: every other build answers "noindex" on every
// response, files included (see lib/site.ts). Read at build time.
const indexingEnabled = process.env.SITE_INDEXING_ENABLED === "true";

const nextConfig: NextConfig = {
  output: process.env.DOELYS_STANDALONE === "true" ? "standalone" : undefined,
  poweredByHeader: false,
  logging: {
    // Keep personal query values, private routes and newsletter tokens out of development logs.
    serverFunctions: false,
    incomingRequests: { ignore: [/\?/, /\/newsletter\/(confirmation|desabonnement|unsubscribe|one-click)(?:[/?]|$)/, /\/admin(?:[/?]|$)/] },
  },
  experimental: {
    serverActions: { bodySizeLimit: "32kb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  headers: async () => [
    {
      source: "/:locale/admin/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "Pragma", value: "no-cache" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        ...(indexingEnabled ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
      ],
    },
    {
      // Newsletter links carry a personal token: never cached, indexed or sent as a referrer.
      // Listed last so that its Referrer-Policy replaces the general one.
      source: "/:locale/newsletter/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
};

export default nextConfig;
