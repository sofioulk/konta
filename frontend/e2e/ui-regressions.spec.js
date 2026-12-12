import { test, expect } from "@playwright/test";

const password = "KontaSecure2026!";

async function register(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Vérification Navigateur");
  await page.getByLabel("Adresse e-mail").fill(`ui-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour, Vérification/ })).toBeVisible();
}

test("server validation focuses the first field and retains registration input", async ({ page }) => {
  await page.route("**/api/register", (route) => route.fulfill({
    status: 422,
    json: {
      message: "Données invalides.",
      errors: {
        name: ["Nom refusé."],
        email: ["Adresse refusée."],
      },
    },
  }));
  await page.goto("/inscription");
  const name = page.getByLabel("Nom complet");
  const email = page.getByLabel("Adresse e-mail");
  await name.fill("Saisie conservée");
  await email.fill("conservee@example.invalid");
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#auth-nom-error")).toHaveText("Nom refusé.");
  await expect(page.locator("#auth-email-error")).toHaveText("Adresse refusée.");
  await expect(name).toHaveValue("Saisie conservée");
  await expect(email).toHaveValue("conservee@example.invalid");
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue(password);
  await name.fill("Saisie corrigée");
  await expect(name).toHaveAttribute("aria-invalid", "false");
});

test("nested entry errors focus the account and retain entered amounts", async ({ page }) => {
  await register(page);
  await page.goto("/ecritures/nouvelle");
  await page.getByRole("button", { name: "Préremplir avec un exemple" }).click();
  await page.getByLabel("Référence de pièce").fill("UI-VALIDATION");
  const account = page.getByRole("combobox", { name: "Compte ligne 1" });
  const debit = page.getByLabel("Débit ligne 1");
  const accountValue = await account.inputValue();
  const debitValue = await debit.inputValue();
  await page.route("**/api/ecritures", (route) => route.fulfill({
    status: 422,
    json: {
      message: "Données invalides.",
      errors: {
        "lignes.0.compte_id": ["Compte non autorisé."],
        "lignes.0.debit_centimes": ["Débit refusé."],
      },
    },
  }));
  await page.getByRole("button", { name: "Enregistrer l’écriture" }).click();
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute("title", accountValue);
  await debit.focus();
  await expect(account).toHaveValue(accountValue);
  await expect(page.locator("#entry-line-0-account-error")).toHaveText("Compte non autorisé.");
  await expect(page.locator("#entry-line-0-debit-error")).toHaveText("Débit refusé.");
  await expect(debit).toHaveAttribute("aria-invalid", "true");
  await expect(debit).toHaveValue(debitValue);
});

test("a failed post-write register refresh requires retry and review", async ({ page }) => {
  await register(page);
  await page.goto("/comptes");
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("8123");
  await page.getByLabel("Libellé du compte").fill("Compte après reprise");
  let failNextRead = true;
  await page.route("**/api/registre", (route) => {
    if (failNextRead) {
      failNextRead = false;
      return route.fulfill({ status: 503, json: { message: "Registre indisponible." } });
    }
    return route.continue();
  });
  const saved = page.waitForResponse((response) => response.url().endsWith("/api/comptes") && response.request().method() === "POST");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  expect((await saved).status()).toBe(201);
  await expect(page.getByRole("alert")).toContainText("Opération enregistrée");
  await page.getByRole("button", { name: "Recharger" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /J’ai vérifié les données actualisées/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: "8123" })).toContainText("Compte après reprise");
});

test("keyboard navigation, theme reveal and intermediate layouts remain usable", async ({ page }) => {
  await register(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Recherche rapide" });
  await expect(palette).toBeVisible();
  for (let index = 0; index < 8; index++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog")))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await palette.getByRole("combobox", { name: "Rechercher une commande" }).fill("Grand livre");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    window.__sawThemeTransition = false;
    new MutationObserver(() => {
      if (document.documentElement.dataset.themeTransition === "true") window.__sawThemeTransition = true;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme-transition"] });
  });
  const initialTheme = await page.locator("html").getAttribute("data-theme");
  expect(initialTheme).toMatch(/^(dark|light)$/);
  await page.getByLabel("Basculer le thème").click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", initialTheme);
  if (await page.evaluate(() => Boolean(document.startViewTransition))) {
    await expect.poll(() => page.evaluate(() => window.__sawThemeTransition)).toBe(true);
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-transition", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => { window.__sawThemeTransition = false; });
  await page.getByLabel("Basculer le thème").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", initialTheme);
  expect(await page.evaluate(() => window.__sawThemeTransition)).toBe(false);

  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/ecritures", "/balance-generale"]) {
      await page.goto(route);
      await expect(page.locator("main.content h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
});
