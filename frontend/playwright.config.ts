import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // The development server compiles pages on their first visit.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", locale: "fr-FR" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
});
