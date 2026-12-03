import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("utilise le mode démo quand la source est absente", async () => {
  vi.stubEnv("VITE_DATA_SOURCE", undefined);
  vi.resetModules();
  const { modeDemo } = await import("./index");
  expect(modeDemo).toBe(true);
});

it("signale une source de données inconnue", async () => {
  vi.stubEnv("VITE_DATA_SOURCE", "unknown");
  vi.resetModules();
  await expect(import("./index")).rejects.toThrow("VITE_DATA_SOURCE invalide");
});
