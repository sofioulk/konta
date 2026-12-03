import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
test.setTimeout(90000);
async function login(page) {
  await page.goto("/");
  await expect(page).toHaveURL(/connexion/);
  await page.getByLabel("Adresse e-mail").fill("karim.benali@konta.ma");
  await page.getByLabel("Mot de passe", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bonjour, Karim" }),
  ).toBeVisible();
}
test("transitions de connexion et d’archivage TVA", async ({ page }, info) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/connexion");
  await page.evaluate(() => {
    window.__maxLoginParticles = 0;
    const observer = new MutationObserver(() => {
      window.__maxLoginParticles = Math.max(
        window.__maxLoginParticles,
        document.querySelectorAll(".particle-flight circle").length,
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__maxLoginParticles))
    .toBe(170);
  await expect(
    page.getByRole("heading", { name: "Bonjour, Karim" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await page.getByRole("button", { name: "Générer un récapitulatif" }).click();
  await page
    .getByRole("button", { name: "Enregistrer l’instantané", exact: true })
    .click();
  await expect(page.locator(".tax-preview.flying")).toHaveCount(1);
  await expect(page.getByRole("status")).toHaveText(
    "Instantané figé enregistré",
  );
  await expect(page.locator(".tax-preview")).toHaveCount(0);
  await page.getByLabel("Basculer le thème").click();
  await expect
    .poll(() =>
      page
        .locator(".theme-reveal-mask circle")
        .evaluate((el) => el.getAnimations().length),
    )
    .toBe(1);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      const effect = animation.effect;
      if (
        effect.target?.closest(".theme-reveal-mask") ||
        effect.pseudoElement === "::view-transition-new(root)"
      ) {
        animation.pause();
        animation.currentTime = 100;
      }
    }
  });
  await page.screenshot({ path: info.outputPath("transition-theme.png") });
  await page.evaluate(() => {
    for (const animation of document.getAnimations())
      if (animation.playState === "paused") animation.play();
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme-transition",
    "true",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByLabel("Basculer le thème").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-theme-transition",
    "true",
  );
  expect(errors).toEqual([]);
});
test("parcours complet, CRUD, états vides et absence d’erreurs console", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await login(page);
  await expect(page.getByText("1 800,00", { exact: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Montants", exact: true }).click();
  await expect(page.getByText("66,67 %", { exact: true })).toBeVisible();
  await page.getByLabel("Période", { exact: true }).selectOption("2026-10");
  await expect(
    page.getByText("Aucune écriture sur la période.").first(),
  ).toBeVisible();
  await page.getByLabel("Période", { exact: true }).selectOption("2026-11");
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Rechercher une commande" })
    .fill("Grand livre");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Grand livre", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Écritures", exact: true })
    .first()
    .click();
  await page
    .getByRole("link", { name: "Nouvelle écriture", exact: true })
    .click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "13/11/2026",
  );
  await page.getByLabel("Date", { exact: true }).fill("14/11/2026");
  await page.getByLabel("Débit ligne 1").fill("abc");
  await expect(page.getByLabel("Débit ligne 1")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page
    .getByRole("button", { name: "Enregistrer l’écriture", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remplir un exemple" }).click();
  await page.getByLabel("Référence", { exact: true }).fill("BQ-TEST-001");
  await page
    .getByRole("button", { name: "Enregistrer l’écriture", exact: true })
    .click();
  await expect(page).toHaveURL(/\/ecritures$/);
  await page.getByRole("button", { name: "BQ-TEST-001", exact: true }).click();
  await page
    .getByRole("button", { name: "Modifier l’écriture", exact: true })
    .click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "14/11/2026",
  );
  await page.getByLabel("Date", { exact: true }).fill("31/02/2026");
  await page
    .getByRole("button", { name: "Enregistrer l’écriture", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("date");
  await page.getByLabel("Date", { exact: true }).fill("14/11/2026");
  await page
    .getByLabel("Libellé", { exact: true })
    .fill("Encaissement corrigé");
  await page
    .getByRole("button", { name: "Enregistrer l’écriture", exact: true })
    .click();
  await expect(page).toHaveURL(/\/ecritures$/);
  await expect(
    page.getByRole("cell", {
      name: "Encaissement corrigé 2 lignes",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "BQ-TEST-001", exact: true }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "BQ-TEST-001", exact: true }),
  ).toHaveCount(0);
  for (const label of [
    "Plan comptable",
    "Journaux",
    "Journal comptable",
    "Grand livre",
    "Balance",
    "TVA",
    "Paramètres",
  ]) {
    await page.getByRole("link", { name: label, exact: true }).first().click();
    await expect(page.locator("main.content h1")).toBeVisible();
  }
  await page.getByLabel("Basculer le thème").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(errors).toEqual([]);
});
for (const { width, theme } of [
  ...[1440, 1024, 768, 390].map((width) => ({ width, theme: "dark" })),
  ...[1440, 390].map((width) => ({ width, theme: "light" })),
])
  test("responsive " + theme + " " + width, async ({ page }, info) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    await page.addInitScript(
      (theme) => localStorage.setItem("konta-theme", theme),
      theme,
    );
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await login(page);
    await page.screenshot({
      path: info.outputPath("dashboard-" + width + ".png"),
      fullPage: true,
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const route of [
      "/comptes",
      "/journaux",
      "/ecritures",
      "/ecritures/nouvelle",
      "/journal-comptable",
      "/grand-livre",
      "/balance-generale",
      "/tva",
      "/parametres",
    ]) {
      if (width < 768) {
        await page.getByRole("button", { name: "Plus", exact: true }).click();
        await page.keyboard.press("Escape");
      }
      await page.evaluate((path) => {
        history.pushState({}, "", path);
        dispatchEvent(new PopStateEvent("popstate"));
      }, route);
      const titles = {
        "/comptes": "Plan comptable",
        "/journaux": "Journaux",
        "/ecritures": "Écritures",
        "/ecritures/nouvelle": "Nouvelle écriture",
        "/journal-comptable": "Journal comptable",
        "/grand-livre": "Grand livre",
        "/balance-generale": "Balance générale",
        "/tva": "TVA et déclarations",
        "/parametres": "Paramètres",
      };
      await expect(page.locator("main.content h1")).toHaveText(titles[route]);
      const overflow = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        elements: [...document.querySelectorAll("body *")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.right > innerWidth + 1 &&
              r.width > 0 &&
              !el.closest(".table-wrap, .aurora")
            );
          })
          .map((el) => ({
            tag: el.tagName,
            class: el.className,
            right: el.getBoundingClientRect().right,
          })),
      }));
      expect(
        overflow.scroll,
        route + JSON.stringify(overflow),
      ).toBeLessThanOrEqual(width);
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: info.outputPath(route.replaceAll("/", "-") + ".png"),
        fullPage: true,
        animations: "disabled",
      });
    }
    expect(errors).toEqual([]);
  });
test("référence exportée", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(
    pathToFileURL(
      resolve(import.meta.dirname, "../../design-export/KONTA Prototype.html"),
    ).href,
  );
  await expect(
    page.getByText("Bienvenue sur Konta", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await page.screenshot({
    path: info.outputPath("prototype-connexion.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByText("Situation de la période", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.screenshot({
    path: info.outputPath("prototype-dashboard.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.mouse.move(0, 0);
  for (const name of [
    "Plan comptable",
    "Journaux",
    "Écritures",
    "Journal comptable",
    "Grand livre",
    "Balance",
    "TVA",
    "Paramètres",
  ]) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: info.outputPath("prototype-" + name + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  }
});
test("comptes, TVA figée, impression et navigation au clavier", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(page);
  await page.getByRole("link", { name: "Plan comptable", exact: true }).click();
  await page
    .getByRole("button", { name: "Nouveau compte", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Numéro de compte", { exact: true }).fill("6123");
  await dialog
    .getByLabel("Libellé du compte", { exact: true })
    .fill("Test fournitures");
  await dialog
    .getByLabel("Type de compte", { exact: true })
    .selectOption("Charges");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "Test fournitures", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Détail 6123", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Libellé du compte", { exact: true })
    .fill("Fournitures corrigées");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "Fournitures corrigées", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Détail 6123", exact: true }).click();
  await dialog.getByRole("button", { name: "Supprimer", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Confirmer la suppression", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "Fournitures corrigées", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Détail 3421", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "Supprimer", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Nouvelle écriture", exact: true })
    .click();
  await page.getByRole("combobox", { name: "Compte ligne 1" }).fill("banq");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Compte ligne 1" }),
  ).toHaveValue("5141 — Banque");
  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await page.getByRole("button", { name: "Générer un récapitulatif" }).click();
  await expect(page.locator(".tax-preview")).toContainText("100,00 DH");
  await page
    .getByRole("button", { name: "Enregistrer l’instantané", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "Instantané figé enregistré",
  );
  await expect(page.locator(".snapshot-row")).toContainText(
    "Coll. 200,00 DH · Déd. 100,00 DH · Net 100,00 DH",
  );
  await page.getByLabel("Période", { exact: true }).selectOption("2026-10");
  await expect(page.locator(".snapshot-row")).toContainText("Net 100,00 DH");
  await page.getByLabel("Période", { exact: true }).selectOption("2026-11");
  for (const [label, title] of [
    ["Journal comptable", "Journal comptable"],
    ["Grand livre", "Grand livre"],
    ["Balance", "Balance générale"],
    ["TVA", "TVA et déclarations"],
  ]) {
    await page.getByRole("link", { name: label, exact: true }).first().click();
    await expect(page.locator("main h1")).toHaveText(title);
    await page.emulateMedia({ media: "print", reducedMotion: "reduce" });
    await expect(page.locator(".sidebar")).toBeHidden();
    await expect(page.locator(".topbar")).toBeHidden();
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    await page.screenshot({
      path: info.outputPath("impression-" + label + ".png"),
      fullPage: true,
      animations: "disabled",
    });
    await page.emulateMedia({ media: "screen", reducedMotion: "reduce" });
  }
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() =>
      Boolean(document.activeElement?.closest("dialog")),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("inscription, profil, déconnexion et routes protégées", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/grand-livre?compte=c4411");
  await expect(page).toHaveURL(/connexion/);
  await page.screenshot({
    path: info.outputPath("connexion.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("link", { name: "Inscription", exact: true }).click();
  await page.getByLabel("Nom complet", { exact: true }).fill("Salma Test");
  await page.getByLabel("Adresse e-mail").fill("salma@example.ma");
  await page.getByLabel("Mot de passe", { exact: true }).fill("Konta123!");
  await page
    .getByRole("button", { name: "Afficher le mot de passe", exact: true })
    .click();
  await expect(
    page.getByLabel("Mot de passe", { exact: true }),
  ).toHaveAttribute("type", "text");
  await page.screenshot({
    path: info.outputPath("inscription.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Créer mon espace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Bonjour, Salma", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Paramètres", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Salma Corrigée");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Profil enregistré.");
  await expect(page.locator(".user-row")).toContainText("Salma Corrigée");
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(page).toHaveURL(/connexion/);
  await page.goto("/balance-generale");
  await expect(page).toHaveURL(/connexion/);
  expect(errors).toEqual([]);
});

for (const status of [401, 419]) {
  test(`une réponse API ${status} termine la session locale`, async ({
    page,
  }) => {
    await login(page);
    await page.route("http://localhost:8000/api/comptes", (route) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: {
          "Access-Control-Allow-Origin": "http://127.0.0.1:5188",
          "Access-Control-Allow-Credentials": "true",
        },
        body: "{}",
      }),
    );
    await page.evaluate(async () => {
      const { http } = await import("/src/services/api/httpClient.js");
      await http.get("/api/comptes").catch(() => {});
    });
    await expect(page).toHaveURL(/connexion/);
    await expect(page.getByRole("alert")).toContainText("session a expiré");
    await page.evaluate(async () => {
      const { mockAccountingService } =
        await import("/src/services/mock/mockService.js");
      mockAccountingService.listerComptes = async () => [];
    });
    await page
      .getByRole("button", { name: "Se connecter", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Bonjour, Karim" }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Plan comptable", exact: true })
      .click();
    await expect(page.getByText("0 / 0 comptes")).toBeVisible();
  });
}

test("une déconnexion serveur en échec libère la session locale", async ({
  page,
}) => {
  await login(page);
  await page.evaluate(async () => {
    const { mockAuthService } =
      await import("/src/services/mock/mockService.js");
    mockAuthService.deconnexion = async () => {
      throw new Error("Serveur indisponible");
    };
  });
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(page).toHaveURL(/connexion/);
  await expect(page.getByRole("alert")).toContainText(
    "Déconnexion locale effectuée",
  );
  await page.goto("/balance-generale");
  await expect(page).toHaveURL(/connexion/);
});

test("une déconnexion déjà expirée libère la session sans alerte serveur", async ({
  page,
}) => {
  await login(page);
  await page.evaluate(async () => {
    const { mockAuthService } =
      await import("/src/services/mock/mockService.js");
    const { ServiceError } = await import("/src/services/errors.js");
    mockAuthService.deconnexion = async () => {
      throw new ServiceError("Session expirée.", 401);
    };
  });
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(page).toHaveURL(/connexion/);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("périodes extrêmes, écriture enregistrée et déconnexion mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(page);
  await page.getByLabel("Année").selectOption("1900");
  await page.getByLabel("Période", { exact: true }).selectOption("1900-01");
  await expect(page.getByLabel("Période", { exact: true })).toHaveValue(
    "1900-01",
  );
  await page.getByLabel("Année").selectOption("2099");
  await page.getByLabel("Période", { exact: true }).selectOption("2099-12");
  await expect(page.getByLabel("Période", { exact: true })).toHaveValue(
    "2099-12",
  );

  await page
    .getByRole("link", { name: "Grand livre", exact: true })
    .first()
    .click();
  await page.evaluate(() => {
    history.pushState({}, "", "/grand-livre?compte=inconnu");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByRole("alert")).toHaveText("Compte introuvable.");
  await expect(page.locator(".ledger-grid")).toHaveCount(0);

  await page.getByLabel("Année").selectOption("2026");
  await page.getByLabel("Période", { exact: true }).selectOption("2026-10");
  await page
    .getByRole("link", { name: "Écritures", exact: true })
    .first()
    .click();
  await page
    .getByRole("link", { name: "Nouvelle écriture", exact: true })
    .click();
  await page.getByLabel("Date", { exact: true }).fill("14/11/2026");
  await page.getByRole("button", { name: "Remplir un exemple" }).click();
  await page.getByLabel("Référence", { exact: true }).fill("BQ-PERIODE-TEST");
  await page
    .getByRole("button", { name: "Enregistrer l’écriture", exact: true })
    .click();
  await expect(page.getByLabel("Période", { exact: true })).toHaveValue(
    "2026-11",
  );
  await expect(page).toHaveURL(/\/ecritures$/);
  await expect(
    page.getByRole("button", { name: "BQ-PERIODE-TEST", exact: true }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Plus", exact: true }).click();
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(page).toHaveURL(/connexion/);
});

test("un chargement des données échoué peut être relancé", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/connexion");
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    const original = accountingService.listerComptes;
    window.failDataLoad = true;
    accountingService.listerComptes = async () => {
      if (window.failDataLoad) {
        throw new Error("Chargement temporairement indisponible");
      }
      return original();
    };
  });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Chargement temporairement indisponible",
  );
  await page.evaluate(() => {
    window.failDataLoad = false;
  });
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(
    page.getByRole("heading", { name: "Bonjour, Karim" }),
  ).toBeVisible();
});

test("une ancienne réponse d’historique ne retire pas une TVA enregistrée", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await login(page);
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    accountingService.listerDeclarationsTva = () =>
      new Promise((resolve) => {
        window.resolveOldHistory = resolve;
      });
  });
  await page.getByRole("link", { name: "TVA", exact: true }).first().click();
  await expect(page.getByText("Chargement de l’historique…")).toBeVisible();
  await page.getByRole("button", { name: "Générer un récapitulatif" }).click();
  await page.getByRole("button", { name: "Enregistrer l’instantané" }).click();
  await expect(page.locator(".snapshot-row")).toContainText("Net 100,00 DH");
  await page.evaluate(() => window.resolveOldHistory([]));
  await expect(page.locator(".snapshot-row")).toContainText("Net 100,00 DH");
});

test("tableau de bord et balance signalent la même anomalie", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/connexion");
  await page.evaluate(async () => {
    const { accountingService } = await import("/src/services/index.js");
    const original = accountingService.listerEcritures;
    accountingService.listerEcritures = async () => {
      const entries = await original();
      entries[0].lignes[0].compteId = "compte-manquant";
      return entries;
    };
  });
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Anomalie comptable" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Balance", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Anomalie comptable" }),
  ).toBeVisible();
});
