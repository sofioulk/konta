import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("utilise les services Laravel sans identifiants de démonstration", async () => {
  const { accountingService, authService, configuration } = await import("./index");
  const { apiAccountingService, apiAuthService } = await import("./api/apiService");
  expect(accountingService).toBe(apiAccountingService);
  expect(authService).toBe(apiAuthService);
  expect(configuration).not.toHaveProperty("identifiants");
});
