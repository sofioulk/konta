import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-live",
  timeout: 90000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5173",
    channel: "msedge",
    locale: "fr-FR",
    headless: true,
    viewport: { width: 1440, height: 1000 },
  },
});
