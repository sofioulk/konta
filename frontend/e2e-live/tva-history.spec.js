import { test, expect } from "@playwright/test";

// Read-only browser fixtures: no registration, accounting mutation or database cleanup.
const api = process.env.API_URL;
const snapshot = {
  id: "1", utilisateurId: "8", periodeDebut: "2025-11-15", periodeFin: "2026-02-28",
  tvaCollecteeCentimes: -500, tvaDeductibleCentimes: 200, montantNetCentimes: -700,
  dateGeneration: "2026-03-01T12:00:00Z",
};

test.beforeEach(async ({ page }) => {
  await page.route(`${api}/api/user`, (route) => route.fulfill({ json: {
    id: "8", nom: "History fixture", email: "history@example.invalid", nomEntreprise: null,
  } }));
  await page.route(`${api}/api/registre`, (route) => route.fulfill({ json: {
    utilisateurId: "8", comptes: [], journaux: [], ecritures: [],
  } }));
});

test("TVA history displays the exact stored period and signed amounts", async ({ page }) => {
  await page.route(`${api}/api/declarations-tva`, async (route) => {
    expect(route.request().headers()["x-konta-expected-user"]).toBe("8");
    await route.fulfill({ json: [snapshot] });
  });
  await page.goto("/tva");
  await expect(page.getByText("Récapitulatif du 15/11/2025 au 28/02/2026")).toBeVisible();
  await expect(page.locator(".snapshot-row")).toContainText(/Net\s+-7,00/);
  await expect(page.getByRole("button", { name: "Génération TVA à venir" })).toBeDisabled();
});

test("TVA history refuses a response belonging to another workspace", async ({ page }) => {
  await page.route(`${api}/api/declarations-tva`, (route) => route.fulfill({ json: [
    { ...snapshot, utilisateurId: "9" },
  ] }));
  await page.goto("/tva");
  await expect(page.getByRole("alert")).toContainText("propriétaire de l’historique TVA");
  await expect(page.locator(".snapshot-row")).toHaveCount(0);
  await expect(page.getByText("Aucun instantané enregistré.")).toHaveCount(0);
});
