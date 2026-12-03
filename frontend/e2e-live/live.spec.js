import { test, expect } from "@playwright/test";

test("navigateur réel : inscription, écriture persistée, balance et TVA", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Intégration Navigateur");
  await page.getByLabel("Adresse e-mail").fill(`browser-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("Konta123!");
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour, Intégration" })).toBeVisible({ timeout: 20000 });
  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  await page.getByRole("link", { name: "Nouvelle écriture" }).click();
  await page.getByRole("button", { name: "Remplir un exemple" }).click();
  await page.getByLabel("Référence", { exact: true }).fill("BQ-LIVE-BROWSER");
  await page.getByRole("button", { name: "Enregistrer l’écriture", exact: true }).click();
  await expect(page.getByRole("button", { name: "BQ-LIVE-BROWSER", exact: true })).toBeVisible({ timeout: 20000 });
  await page.reload();
  await expect(page.getByRole("button", { name: "BQ-LIVE-BROWSER", exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole("link", { name: "Balance", exact: true }).click();
  await expect(page.getByText("Balance équilibrée")).toBeVisible();
  await page.getByRole("link", { name: "TVA", exact: true }).click();
  await expect(page.getByText("Calcul indicatif basé sur les mouvements comptables enregistrés.", { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});
