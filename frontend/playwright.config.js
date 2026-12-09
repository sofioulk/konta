import { defineConfig } from "@playwright/test";
export default defineConfig({
  globalSetup: "./scripts/verify-mock-mode.mjs",
  testDir: "./e2e",
  timeout: 45000,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:5188",
    channel: "msedge",
    locale: "fr-FR",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
