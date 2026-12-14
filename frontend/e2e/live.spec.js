import { test, expect } from "@playwright/test";
import { requireIsolatedLiveTestTarget } from "../scripts/live-test-safety.mjs";

test.beforeEach(async ({}, testInfo) => {
  const { frontendUrl } = await requireIsolatedLiveTestTarget();
  if (new URL(testInfo.project.use.baseURL).origin !== frontendUrl)
    throw new Error("Live tests refused: Playwright must use the verified isolated frontend.");
});

test("navigateur réel : inscription, écriture persistée, balance et TVA", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Intégration Navigateur");
  await page.getByLabel("Adresse e-mail").fill(`browser-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
  await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour, Intégration" })).toBeVisible({ timeout: 20000 });
  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  await page.locator(".topbar").getByRole("button", { name: "Nouvelle écriture", exact: true }).click();
  await page.getByRole("button", { name: "Préremplir avec un exemple" }).click();
  await page.getByLabel("Référence de pièce", { exact: true }).fill("BQ-LIVE-BROWSER");
  await page.getByLabel("Date de pièce", { exact: true }).fill(await page.getByLabel("Date comptable", { exact: true }).inputValue());
  await page.getByRole("button", { name: "Enregistrer le brouillon", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "BQ-LIVE-BROWSER" })).toBeVisible({ timeout: 20000 });
  await page.reload();
  const draft = page.getByRole("row").filter({ hasText: "BQ-LIVE-BROWSER" });
  await expect(draft).toBeVisible({ timeout: 20000 });
  await draft.getByRole("button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Valider l’écriture" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer la validation" }).click();
  await expect(page.getByRole("row").filter({ hasText: "BQ-LIVE-BROWSER" })).toContainText("Validée");
  await page.getByRole("dialog").getByRole("button", { name: "Fermer", exact: true }).click();
  await page.getByRole("link", { name: "Balance", exact: true }).click();
  await page.emulateMedia({ media: "print" });
  try {
    await expect(page.getByText("Équilibre global : équilibré", { exact: false })).toBeVisible();
  } finally {
    await page.emulateMedia({ media: "screen" });
  }
  await expect(page.getByRole("row").filter({ hasText: "3421" })).toContainText("1 200,00");
  await page.getByRole("link", { name: "TVA", exact: true }).click();
  await expect(page.getByText("Calcul fondé sur les écritures validées de la période,", { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});

test("navigateur réel : CRUD, contrôles, rapports, récapitulatif et profil", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const email = `workflow-${Date.now()}@example.ma`;
  const password = "KontaSecure2026!";
  const reference = `BQ-UI-${Date.now()}`;

  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Parcours Intégration");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour, Parcours" })).toBeVisible({ timeout: 20000 });

  await page.getByRole("link", { name: "Plan comptable", exact: true }).first().click();
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("5141");
  await page.getByLabel("Libellé du compte").fill("Doublon");
  const duplicateRequest = page.waitForResponse(
    (response) => response.url().endsWith("/api/comptes") && response.request().method() === "POST",
    { timeout: 15000 },
  );
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  expect((await duplicateRequest).status()).toBe(422);
  await expect(page.getByLabel("Numéro de compte")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Numéro de compte")).toBeFocused();
  await expect(page.getByLabel("Numéro de compte")).toHaveValue("5141");
  await expect(page.getByLabel("Libellé du compte")).toHaveValue("Doublon");
  await page.getByLabel("Numéro de compte").fill("8899");
  await page.getByLabel("Libellé du compte").fill("Compte temporaire");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: "Détail 8899" })).toBeVisible();
  await page.getByRole("button", { name: "Détail 8899" }).click();
  await page.getByLabel("Libellé du compte").fill("Compte modifié");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "8899" })).toContainText("Compte modifié");
  await page.getByRole("button", { name: "Détail 8899" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer la suppression" }).click();
  await expect(page.getByRole("button", { name: "Détail 8899" })).toHaveCount(0);

  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  await page.locator(".topbar").getByRole("button", { name: "Nouvelle écriture", exact: true }).click();
  await page.getByRole("combobox", { name: "Journal" }).selectOption({ label: "BQ — Banque" });
  await page.getByLabel("Référence de pièce", { exact: true }).fill(reference);
  await page.getByLabel("Libellé", { exact: true }).fill("Encaissement client avec TVA");
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  for (const [line, number] of [[1, "5141"], [2, "7111"], [3, "4455"]]) {
    await page.getByRole("combobox", { name: `Compte ligne ${line}` }).fill(number);
    await page.getByRole("listbox", { name: `Compte ligne ${line}` })
      .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
  }
  await page.getByLabel("Débit ligne 1").fill("1200");
  await page.getByLabel("Crédit ligne 2").fill("999");
  await page.getByLabel("Crédit ligne 3").fill("200");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Crédit ligne 2").fill("1000");
  await expect(page.locator(".balance-summary")).toContainText("Écriture équilibrée");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();
  await page.getByLabel("Rechercher une écriture").fill(reference);
  await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();
  await page.getByLabel("Rechercher une écriture").fill("introuvable");
  await expect(page.getByText("Aucune écriture ne correspond aux filtres.")).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();

  await page.getByRole("link", { name: "Journaux", exact: true }).first().click();
  await expect(page.getByRole("link", { name: /BQ.*0 écriture/ })).toBeVisible();
  await page.getByRole("link", { name: "Journal comptable", exact: true }).first().click();
  await expect(page.getByText("Aucune écriture validée pour cette période.")).toBeVisible();
  await page.evaluate(() => {
    window.__printCalled = false;
    window.print = () => { window.__printCalled = true; };
  });
  await page.getByRole("button", { name: "Imprimer" }).click();
  expect(await page.evaluate(() => window.__printCalled)).toBe(true);
  const currentPeriod = await page.getByRole("combobox", { name: "Période" }).inputValue();
  const otherPeriod = `${currentPeriod.slice(0, 5)}${currentPeriod.endsWith("-01") ? "02" : "01"}`;
  await page.getByRole("combobox", { name: "Période" }).selectOption(otherPeriod);
  await expect(page.getByText("Aucune écriture validée pour cette période.")).toBeVisible();
  await page.getByRole("combobox", { name: "Période" }).selectOption(currentPeriod);
  await expect(page.getByText("Aucune écriture validée pour cette période.")).toBeVisible();
  await page.getByRole("link", { name: "Balance", exact: true }).first().click();
  await page.emulateMedia({ media: "print" });
  try {
    await expect(page.getByText("aucune activité comptable ni solde initial", { exact: false })).toBeVisible();
  } finally {
    await page.emulateMedia({ media: "screen" });
  }
  await page.getByRole("link", { name: "Grand livre", exact: true }).first().click();
  await page.getByRole("combobox", { name: "Compte", exact: true }).selectOption({ label: "5141 — Banque" });
  await expect(page.getByText("Aucun mouvement pour ce compte sur la période.")).toBeVisible();

  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await page.getByRole("button", { name: "Enregistrer un récapitulatif TVA" }).click();
  await page.getByRole("button", { name: "Confirmer et enregistrer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Récapitulatif TVA enregistré." })).toBeVisible();
  await page.reload();
  await expect(page.locator(".snapshot-row")).toHaveCount(1);

  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  const draftId = await page.getByRole("row").filter({ hasText: reference })
    .getByRole("link", { name: /Modifier le brouillon/ }).getAttribute("href");
  expect(draftId).toMatch(/\/ecritures\/\d+\/modifier$/);
  await page.goto(draftId);
  await page.getByLabel("Libellé", { exact: true }).fill("Encaissement modifié");
  await page.getByLabel("Débit ligne 1").fill("1500");
  await page.getByLabel("Crédit ligne 2").fill("1300");
  await expect(page.getByLabel("Crédit ligne 3")).toHaveValue("200,00");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByRole("row").filter({ hasText: reference })).toContainText("1 500,00");
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: reference })).toContainText("Encaissement modifié");
  await page.getByRole("row").filter({ hasText: reference }).getByRole("button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer la suppression" }).click();
  await expect(page.getByRole("row").filter({ hasText: reference })).toHaveCount(0);

  await page.getByRole("link", { name: "Paramètres" }).first().click();
  await page.getByLabel("Nom complet", { exact: true }).fill("Profil Vérifié");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Profil enregistré" })).toBeVisible();
  await page.getByRole("radio", { name: "Clair" }).click();
  await expect(page.getByRole("radio", { name: "Clair" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Déconnexion" }).click();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("incorrect");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Profil Vérifié", { exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole("link", { name: "Paramètres", exact: true }).first().click();
  await expect(page.getByRole("radio", { name: "Clair" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await expect(page.locator(".snapshot-row")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test.describe("navigation mobile réelle", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("inscription, saisie et accès aux référentiels", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/inscription");
    await page.getByLabel("Nom complet").fill("Mobile Intégration");
    await page.getByLabel("Adresse e-mail").fill(`mobile-${Date.now()}@example.ma`);
    await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
    await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
    await page.getByRole("button", { name: "Créer mon espace" }).click();
    await expect(page.getByRole("heading", { name: "Bonjour, Mobile" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeVisible();
    await page.locator(".mobile-fab").click();
    await page.getByRole("button", { name: "Préremplir avec un exemple" }).click();
    const reference = `BQ-MOBILE-${Date.now()}`;
    await page.getByLabel("Référence de pièce", { exact: true }).fill(reference);
    await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();
    await page.getByRole("navigation", { name: "Navigation mobile" })
      .getByRole("button", { name: "Plus" }).click();
    await page.getByRole("dialog", { name: "Plus" })
      .getByRole("link", { name: "Plan comptable" }).click();
    await expect(page.getByRole("heading", { name: "Plan comptable" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test("COR-2 : sessions croisées et reprise de déconnexion après rechargement", async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const suffix = Date.now();
  const password = "Une phrase COR2 sûre !";
  async function register(tab, name, email) {
    await tab.goto("/inscription");
    await tab.getByLabel("Nom complet").fill(name);
    await tab.getByLabel("Adresse e-mail").fill(email);
    await tab.getByLabel("Mot de passe", { exact: true }).fill(password);
    await tab.getByLabel("Confirmer le mot de passe").fill(password);
    await expect(tab.getByRole("button", { name: "Créer mon espace" })).toBeEnabled();
    const response = tab.waitForResponse((r) => r.url().endsWith("/api/register") && r.request().method() === "POST", { timeout: 20000 });
    await tab.getByRole("button", { name: "Créer mon espace" }).click();
    const registered = await response;
    expect(registered.status()).toBe(201);
    const user = await registered.json();
    expect(user.id).toMatch(/^[1-9][0-9]*$/);
    await expect(tab.getByText(name, { exact: true }).first()).toBeVisible();
    return user;
  }
  const first = await register(page, "COR2 Alpha", "cor2-a-" + suffix + "@example.invalid");
  await page.goto("/comptes");
  await expect(page.getByRole("heading", { name: "Plan comptable" })).toBeVisible();

  // Two tabs share browser cookies, but the first tab still holds Alpha's UI state.
  const other = await context.newPage();
  await other.emulateMedia({ reducedMotion: "reduce" });
  await other.goto("/");
  await other.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(other.getByRole("button", { name: "Se connecter", exact: true })).toBeVisible();
  // Wait for logout confirmation before a hard navigation can interrupt its cleanup.
  await expect(other.getByRole("button", { name: "Se connecter", exact: true })).toBeEnabled();
  const email = "cor2-b-" + suffix + "@example.invalid";
  const second = await register(other, "COR2 Bravo", email);
  await expect(page.getByText("COR2 Alpha", { exact: true }).first()).toBeVisible();

  const rejected = await page.evaluate(async ({ staleId }) => {
    const { http } = await import("/src/services/api/httpClient.js");
    const results = [];
    // First read exercises the real client's automatically supplied owner header.
    try {
      const response = await http.get("/api/registre");
      results.push({ method: "get", endpoint: "/api/registre", status: response.status, code: response.data?.code ?? null });
    } catch (error) {
      results.push({ method: "get", endpoint: "/api/registre", status: error.statut ?? null, code: error.donnees?.code ?? null });
    }
    // Keep the original intended identity after the first conflict closes local access.
    for (const [method, url, data] of [
      ["get", "/api/declarations-tva"],
      ["patch", "/api/user", { nom: "Modification interdite" }],
      ["post", "/api/comptes", { numeroCompte: "8899", libelleCompte: "Compte interdit" }],
      ["post", "/api/declarations-tva", { periodeDebut: "2026-12-01", periodeFin: "2026-12-31",
        tvaFactureeAttendueCentimes: 0, tvaRecuperableAttendueCentimes: 0 }],
      ["post", "/api/logout"],
    ]) {
      try {
        const response = await http.request({ method, url, data, headers: { "X-Konta-Expected-User": staleId } });
        results.push({ method, endpoint: url, status: response.status, code: response.data?.code ?? null });
      } catch (error) {
        results.push({ method, endpoint: url, status: error.statut ?? null, code: error.donnees?.code ?? null });
      }
    }
    return results;
  }, { staleId: first.id });
  expect(rejected).toEqual([
    ["get", "/api/registre"],
    ["get", "/api/declarations-tva"],
    ["patch", "/api/user"],
    ["post", "/api/comptes"],
    ["post", "/api/declarations-tva"],
    ["post", "/api/logout"],
  ].map(([method, endpoint]) => ({ method, endpoint, status: 409, code: "SESSION_CHANGED" })));
  await expect(page.getByRole("button", { name: "Continuer avec le compte connecté" })).toBeVisible();
  await expect(page.getByText("COR2 Alpha", { exact: true })).toHaveCount(0);

  const state = await other.evaluate(async ({ owner }) => {
    const { http } = await import("/src/services/api/httpClient.js");
    const profile = (await http.get("/api/user")).data;
    const register = (await http.get("/api/registre", { headers: { "X-Konta-Expected-User": owner } })).data;
    return { id: profile.id, name: profile.nom, forbiddenAccount: register.comptes.some((a) => a.numeroCompte === "8899") };
  }, { owner: second.id });
  expect(state).toEqual({ id: second.id, name: "COR2 Bravo", forbiddenAccount: false });

  // Simulate an unconfirmed logout without changing the server's authenticated session.
  await other.route("**/api/logout", (route) => route.abort("failed"));
  await other.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(other.getByRole("button", { name: "Réessayer la déconnexion" })).toBeVisible();
  await other.reload();
  await expect(other.getByRole("button", { name: "Réessayer la déconnexion" })).toBeVisible();
  await expect(other.getByText("COR2 Bravo", { exact: true })).toHaveCount(0);
  await other.unroute("**/api/logout");
  const logout = other.waitForResponse((r) => r.url().endsWith("/api/logout") && r.request().method() === "POST");
  await other.getByRole("button", { name: "Réessayer la déconnexion" }).click();
  const loggedOut = await logout;
  expect(loggedOut.status()).toBe(204);
  expect(loggedOut.request().headers()["x-konta-expected-user"]).toBe(second.id);
  const guestStatus = await other.evaluate(async () => {
    const { http } = await import("/src/services/api/httpClient.js");
    try { return (await http.get("/api/user")).status; } catch (error) { return error.statut; }
  });
  expect(guestStatus).toBe(401);
  await other.getByLabel("Adresse e-mail").fill(email);
  await other.getByLabel("Mot de passe", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(other.getByText("COR2 Bravo", { exact: true }).first()).toBeVisible();
  await other.reload();
  await expect(other.getByText("COR2 Bravo", { exact: true }).first()).toBeVisible();
});
