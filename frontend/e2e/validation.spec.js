import { test, expect } from "@playwright/test";

async function login(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bonjour, Karim" }),
  ).toBeVisible();
}

test("l’exemple fonctionne pour un nouvel espace sans écritures", async ({ page }) => {
  await page.goto("/connexion");
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    accountingService.listerEcritures = async () => [];
  });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  await page.getByRole("link", { name: "Nouvelle écriture", exact: true }).click();
  await page.getByRole("button", { name: "Remplir un exemple" }).click();
  await expect(page.getByLabel("Journal", { exact: true })).toHaveValue("jVE");
  await expect(page.getByLabel("Libellé", { exact: true })).toHaveValue(
    "Vente de marchandises à crédit — TVA 20 %",
  );
  await expect(
    page.getByRole("combobox", { name: "Compte ligne 1" }),
  ).toHaveValue(/3421/);
  await expect(
    page.getByRole("combobox", { name: "Compte ligne 2" }),
  ).toHaveValue(/7111/);
  await expect(
    page.getByRole("combobox", { name: "Compte ligne 3" }),
  ).toHaveValue(/4455/);
  await expect(page.getByLabel("Débit ligne 1")).toHaveValue("1200,00");
  await expect(page.getByLabel("Crédit ligne 2")).toHaveValue("1000,00");
  await expect(page.getByLabel("Crédit ligne 3")).toHaveValue("200,00");

  await page.getByLabel("Référence", { exact: true }).fill("VE-EXEMPLE-VIDE");
  await page.getByRole("button", { name: "Enregistrer l’écriture" }).click();
  await expect(page).toHaveURL(/\/ecritures$/);
  await expect(
    page.getByRole("row", { name: /VE-EXEMPLE-VIDE/ }),
  ).toContainText("3 lignes");

  await page
    .getByRole("link", { name: "Balance", exact: true })
    .first()
    .click();
  const client = page.getByRole("row", { name: /3421 Clients/ });
  const sales = page.getByRole("row", { name: /7111 Ventes de marchandises/ });
  const vat = page.getByRole("row", { name: /4455 TVA facturée/ });
  await expect(client.getByRole("cell").nth(3)).toHaveText("1 200,00");
  await expect(client.getByRole("cell").nth(5)).toHaveText("1 200,00");
  await expect(sales.getByRole("cell").nth(4)).toHaveText("1 000,00");
  await expect(sales.getByRole("cell").nth(6)).toHaveText("1 000,00");
  await expect(vat.getByRole("cell").nth(4)).toHaveText("200,00");
  await expect(vat.getByRole("cell").nth(6)).toHaveText("200,00");
});

test("un compte confirmé reste visible si son rafraîchissement échoue", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Plan comptable", exact: true }).click();
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    accountingService.listerComptes = async () => { throw new Error("Réseau indisponible"); };
  });
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("1234");
  await page.getByLabel("Libellé du compte").fill("Compte confirmé");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Compte confirmé")).toBeVisible();
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
});

test("inscription : messages Laravel par champ, focus et valeurs conservées", async ({
  page,
}) => {
  await page.goto("/inscription");
  await page.evaluate(async () => {
    const { authService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    authService.inscription = async () => {
      throw new ServiceError("Données invalides.", 422, {
        name: ["Nom déjà utilisé."],
        email: ["Adresse déjà utilisée."],
        password_confirmation: ["La confirmation ne correspond pas."],
      });
    };
  });
  await page.getByLabel("Nom complet").fill("Salma Test");
  await page.getByLabel("Adresse e-mail").fill("salma@example.ma");
  await page.getByLabel("Mot de passe", { exact: true }).fill("Konta123!");
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  const name = page.getByLabel("Nom complet");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await expect(page.locator("#auth-nom-error")).toHaveText("Nom déjà utilisé.");
  await expect(page.locator("#auth-email-error")).toHaveText(
    "Adresse déjà utilisée.",
  );
  await expect(page.locator("#auth-pwd-error")).toHaveText(
    "La confirmation ne correspond pas.",
  );
  await expect(name).toHaveValue("Salma Test");
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue(
    "Konta123!",
  );
  await name.fill("Salma Corrigée");
  await expect(name).toHaveAttribute("aria-invalid", "false");
  await expect(name).toBeFocused();
  await page.evaluate(async () => {
    const { authService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    authService.inscription = async () => {
      throw new ServiceError("Inscription momentanément indisponible.", 422);
    };
  });
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(name).toHaveValue("Salma Corrigée");
});

test("compte et écriture : champs et lignes imbriquées de Laravel", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Plan comptable", exact: true }).click();
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("1234");
  await page.getByLabel("Libellé du compte").fill("Essai");
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    accountingService.enregistrerCompte = async () => {
      throw new ServiceError("Données invalides.", 422, {
        numero_compte: ["Numéro réservé."],
        libelle_compte: ["Libellé trop court."],
      });
    };
  });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer" })
    .click();
  const number = page.getByLabel("Numéro de compte");
  await expect(number).toBeFocused();
  await expect(number).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#account-number-error")).toHaveText(
    "Numéro réservé.",
  );
  await expect(page.locator("#account-label-error")).toHaveText(
    "Libellé trop court.",
  );
  await expect(number).toHaveValue("1234");
  await page.getByRole("button", { name: "Fermer", exact: true }).click();

  await page
    .getByRole("link", { name: "Écritures", exact: true })
    .first()
    .click();
  await page.getByRole("link", { name: "Nouvelle écriture" }).click();
  await page.getByRole("button", { name: "Remplir un exemple" }).click();
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    accountingService.creerEcriture = async () => {
      throw new ServiceError("Données invalides.", 422, {
        "lignes.0.compte_id": ["Compte non autorisé."],
        "lignes.0.debit_centimes": ["Débit refusé."],
      });
    };
  });
  const debit = page.getByLabel("Débit ligne 1");
  const account = page.getByRole("combobox", { name: "Compte ligne 1" });
  const accountLabel = await account.inputValue();
  const amount = await debit.inputValue();
  await page.getByRole("button", { name: "Enregistrer l’écriture" }).click();
  await expect(account).toBeFocused();
  await expect(account).toHaveValue(accountLabel);
  await expect(
    page
      .getByRole("listbox", { name: "Compte ligne 1" })
      .getByRole("option")
      .first(),
  ).toBeVisible();
  await expect(page.locator("#entry-line-0-account-error")).toHaveText(
    "Compte non autorisé.",
  );
  await expect(page.locator("#entry-line-0-debit-error")).toHaveText(
    "Débit refusé.",
  );
  await expect(debit).toHaveAttribute("aria-invalid", "true");
  await expect(debit).toHaveValue(amount);
});

test("profil et TVA : champs Laravel et sélecteur de période", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("link", { name: "Paramètres", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Karim Modifié");
  await page.evaluate(async () => {
    const { authService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    authService.modifierProfil = async () => {
      throw new ServiceError("Données invalides.", 422, {
        name: ["Nom refusé."],
        email: ["Adresse refusée."],
      });
    };
  });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByLabel("Nom", { exact: true })).toBeFocused();
  await expect(page.locator("#profile-name-error")).toHaveText("Nom refusé.");
  await expect(page.locator("#profile-email-error")).toHaveText(
    "Adresse refusée.",
  );
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue(
    "Karim Modifié",
  );

  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await page.getByRole("button", { name: "Générer un récapitulatif" }).click();
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    const { ServiceError } = await import("/src/services/errors.js");
    accountingService.creerDeclarationTva = async () => {
      throw new ServiceError("Données invalides.", 422, {
        periode_debut: ["Période non autorisée."],
      });
    };
  });
  await page.getByRole("button", { name: "Enregistrer l’instantané" }).click();
  const period = page.getByLabel("Période");
  await expect(period).toBeFocused();
  await expect(period).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#tva-period-error")).toContainText(
    "Période non autorisée.",
  );
  await expect(page.locator(".tax-preview")).toBeVisible();
  await period.selectOption("2026-10");
  await expect(period).toHaveAttribute("aria-invalid", "false");
  await expect(page.locator(".tax-preview")).toHaveCount(0);
});
