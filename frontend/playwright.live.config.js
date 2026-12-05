import { defineConfig } from "@playwright/test";
import { requireIsolatedLiveTestTarget } from "./scripts/live-test-safety.mjs";

const { frontendUrl } = await requireIsolatedLiveTestTarget();

export default defineConfig({
  testDir: "./e2e-live",
  timeout: 180000,
  expect: { timeout: 20000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: frontendUrl,
    channel: "msedge",
    locale: "fr-FR",
    headless: true,
    viewport: { width: 1440, height: 1000 },
  },
});
