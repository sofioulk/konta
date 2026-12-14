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
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute("title", accountValue);
  await debit.focus();
  await expect(account).toHaveValue(accountValue);
  await expect(page.locator("#entry-line-0-account-error")).toHaveText("Compte non autorisé.");
  await expect(page.locator("#entry-line-0-debit-error")).toHaveText("Débit refusé.");
  await expect(debit).toHaveAttribute("aria-invalid", "true");
  await expect(debit).toHaveValue(debitValue);
  await account.focus();
  await account.fill("AucunCompteCorrespondant");
  await expect(page.getByRole("status").filter({ hasText: "Aucun compte trouvé." })).toBeAttached();
  await expect(account).toHaveAttribute("aria-describedby", /instructions/);
  await account.press("ArrowDown");
  await expect(account).not.toHaveAttribute("aria-activedescendant");
  await account.press("Escape");
  await debit.focus();
  await expect(account).toHaveValue(accountValue);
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
  const numberHeader = page.getByRole("columnheader", { name: "N° de compte", exact: true });
  const labelHeader = page.getByRole("columnheader", { name: "Libellé du compte", exact: true });
  await expect(numberHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(numberHeader).toContainText("↑");
  await expect(labelHeader).not.toHaveAttribute("aria-sort");
  await expect(labelHeader).not.toContainText("↑");
  await labelHeader.getByRole("button").click();
  await expect(labelHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(labelHeader).toContainText("↑");
  await expect(numberHeader).not.toHaveAttribute("aria-sort");
  await expect(numberHeader).not.toContainText("↑");
  const labels = await page.locator("tbody tr td:nth-child(2)").allTextContents();
  expect(labels.length).toBeGreaterThan(0);
  expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "fr")));
  await numberHeader.getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(numberHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(labelHeader).not.toHaveAttribute("aria-sort");
  const numbers = await page.locator("tbody tr td:first-child").allTextContents();
  expect(numbers).toEqual([...numbers].sort((a, b) => a.localeCompare(b, "fr")));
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
  await page.keyboard.press("Meta+k");
  await expect(palette).toBeVisible();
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

  await page.getByRole("link", { name: "Paramètres", exact: true }).first().click();
  const themes = page.getByRole("radiogroup", { name: "Thème" });
  const dark = themes.getByRole("radio", { name: "Sombre" });
  const light = themes.getByRole("radio", { name: "Clair" });
  await dark.click();
  await expect(dark).toHaveAttribute("tabindex", "0");
  await expect(light).toHaveAttribute("tabindex", "-1");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Enregistrer", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dark).toBeFocused();
  const scrollTop = await page.evaluate(() => window.scrollY);
  for (const key of ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"]) {
    for (const next of [light, dark]) {
      await page.keyboard.press(key);
      await expect(next).toBeFocused();
      await expect(next).toHaveAttribute("aria-checked", "true");
      await expect(next).toHaveAttribute("tabindex", "0");
      await expect(themes.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollTop);
    }
  }
  await light.focus();
  await page.keyboard.press("Space");
  await expect(light).toHaveAttribute("aria-checked", "true");
  await expect(light).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await themes.evaluate((element) => element.contains(document.activeElement))).toBe(false);
  await page.keyboard.press("Shift+Tab");
  await expect(light).toBeFocused();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => { window.__sawThemeTransition = false; });
  await page.keyboard.press("ArrowRight");
  await expect(dark).toBeFocused();
  await expect(dark).toHaveAttribute("aria-checked", "true");
  if (await page.evaluate(() => Boolean(document.startViewTransition))) {
    await expect.poll(() => page.evaluate(() => window.__sawThemeTransition)).toBe(true);
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-transition", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const width of [390, 767, 768, 769, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/ecritures", "/balance-generale"]) {
      await page.goto(route);
      await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (route === "/" && width >= 768 && width <= 1099) {
        const cards = page.locator(".dashboard-grid > .card");
        await expect(cards).toHaveCount(6);
        const tops = await cards.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().top));
        expect(tops.every((top, index) => index === 0 || top >= tops[index - 1])).toBe(true);
      }
      if (width === 768 || width === 769) {
        await expect(page.locator(".shell")).toHaveCSS("display", "grid");
        await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeHidden();
        await page.getByRole("button", { name: "Déplier la barre latérale" }).click();
        await expect(page.locator(".sidebar")).toHaveCSS("width", "248px");
        await expect(page.locator(".sidebar .nav .side-label").first()).toBeVisible();
        expect(await page.locator(".topbar").evaluate((bar) => {
          const bounds = bar.getBoundingClientRect();
          return [...bar.querySelector(".top-actions").children].every((element) => {
            const rect = element.getBoundingClientRect();
            return rect.left >= bounds.left && rect.right <= bounds.right;
          });
        })).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (width === 769 && route === "/") {
          await page.getByRole("button", { name: "Replier la barre latérale" }).click();
          await page.setViewportSize({ width, height: 600 });
          await expect(page.locator(".sidebar")).toHaveCSS("width", "76px");
          await page.locator(".sidebar .nav a").last().focus();
          expect(await page.locator(".sidebar .nav").evaluate((nav) => nav.scrollTop)).toBeGreaterThan(0);
          await page.locator(".settings-link").focus();
          await page.keyboard.press("Tab");
          const logout = page.locator(".user-row").getByRole("button", { name: "Déconnexion", exact: true });
          await expect(logout).toBeFocused();
          await expect(logout).toHaveCSS("outline-style", "solid");
          expect(await logout.evaluate((button) => {
            const rect = button.getBoundingClientRect();
            const sidebar = button.closest(".sidebar").getBoundingClientRect();
            return rect.left >= sidebar.left && rect.right <= sidebar.right && rect.bottom <= sidebar.bottom &&
              button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
          })).toBe(true);
          await page.setViewportSize({ width, height: 900 });
        }
      }
    }
  }
});

test("primary labels and balance ring viewports preserve their visual contracts", async ({ page }) => {
  await register(page);
  for (const theme of ["dark", "light"]) {
    if (await page.locator("html").getAttribute("data-theme") !== theme)
      await page.getByLabel("Basculer le thème").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const primary = page.locator(".topbar .btn-primary");
    await expect(primary).toBeEnabled();
    await primary.hover();
    await primary.focus();
    await expect(primary).toHaveCSS("color", "rgb(7, 8, 13)");
    await expect(primary).toHaveCSS("background-image", "linear-gradient(135deg, rgb(124, 92, 255), rgb(34, 211, 238))");
    const small = page.locator(".ring-svg > svg");
    await expect(small).toHaveCSS("overflow", "visible");
    await expect(small).toHaveAttribute("viewBox", "0 0 120 120");
    await expect(small).toHaveCSS("width", "112px");
    await expect(small).toHaveCSS("height", "112px");
    await expect(small.locator("circle").first()).toHaveAttribute("r", "46");
    await expect(small.locator("circle").first()).toHaveAttribute("stroke-width", "9");
  }
  await page.goto("/ecritures/nouvelle");
  await page.getByRole("button", { name: "Préremplir avec un exemple" }).click();
  const large = page.locator(".ring-large .ring-svg > svg");
  await expect(large.locator(".ring-ok")).toBeAttached();
  await expect(large).toHaveCSS("overflow", "visible");
  await expect(large).toHaveAttribute("viewBox", "0 0 120 120");
  await expect(large.locator("circle").first()).toHaveAttribute("r", "50");
  await expect(large.locator("circle").first()).toHaveAttribute("stroke-width", "7");
  for (const [width, size] of [[1440, "240px"], [1024, "160px"]]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(large).toHaveCSS("width", size);
    await expect(large).toHaveCSS("height", size);
  }
});

test("journal text adapts to both themes while chart colors retain their identities", async ({ page }) => {
  const loaded = page.waitForResponse((response) =>
    response.url().endsWith("/api/registre") && response.request().method() === "GET");
  await register(page);
  const response = await loaded;
  expect(response.status()).toBe(200);
  const initial = await response.json();
  expect(initial.journaux).toHaveLength(5);
  expect(initial.ecritures).toHaveLength(0);
  const bank = initial.comptes.find((account) => account.numeroCompte === "5141");
  const sales = initial.comptes.find((account) => account.numeroCompte === "7111");
  expect(bank).toBeDefined();
  expect(sales).toBeDefined();
  const date = `${await page.getByLabel("Période", { exact: true }).inputValue()}-01`;
  // Presentation-only entry fixture: no entry POSTs or persisted accounting movements.
  await page.route("**/api/registre", (route) => route.fulfill({ json: {
    ...initial,
    ecritures: initial.journaux.map((journal, index) => ({
      id: String(9000 + index), utilisateurId: initial.utilisateurId, journalId: journal.id,
      dateEcriture: date, datePiece: date, referencePiece: `VISUAL-${index}`,
      libelleEcriture: `Présentation ${journal.codeJournal}`, numeroEcriture: 1,
      validatedAt: `${date}T12:00:00Z`, createdAt: null, updatedAt: null,
      contrepassationDeId: null, revision: "a".repeat(64),
      lignes: [
        { id: String(9100 + index * 2), compteId: bank.id, debitCentimes: 10000, creditCentimes: 0, ordre: 1 },
        { id: String(9101 + index * 2), compteId: sales.id, debitCentimes: 0, creditCentimes: 10000, ordre: 2 },
      ],
    })),
  } }));
  await page.goto("/");
  for (const theme of ["dark", "light"]) {
    if (await page.locator("html").getAttribute("data-theme") !== theme)
      await page.getByLabel("Basculer le thème").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const [path, selector] of [
      ["/", ".journal-tile"], ["/ecritures", ".journal-badge"],
      ["/journaux", ".journal-code"], ["/journal-comptable", ".journal-badge"],
    ]) {
      await page.goto(path);
      const labels = page.locator(selector);
      await expect(labels).toHaveCount(5);
      const colors = await labels.evaluateAll((elements) => {
        const context = document.createElement("canvas").getContext("2d");
        const rgb = (color) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data];
        };
        const root = getComputedStyle(document.documentElement);
        const text = rgb(root.getPropertyValue("--text"));
        return elements.map((element) => {
          const style = getComputedStyle(element);
          const journal = rgb(root.getPropertyValue(`--journal-${element.textContent.trim()}`));
          return {
            actual: rgb(style.color).slice(0, 3),
            expected: journal.slice(0, 3).map((channel, index) => Math.round((channel + text[index]) / 2)),
          };
        });
      });
      for (const color of colors)
        color.actual.forEach((channel, index) => expect(Math.abs(channel - color.expected[index])).toBeLessThanOrEqual(1));
      if (path === "/") {
        await expect(page.locator(".donut svg > circle")).toHaveCount(6);
        // Compare chart strokes and swatches with the original, unmixed journal variables.
        const chartColors = await page.locator(".donut-legend .row-between").evaluateAll((rows) =>
          rows.map((row, index) => {
            const original = getComputedStyle(document.documentElement)
              .getPropertyValue(`--journal-${row.querySelector(".mono").textContent.trim()}`).trim();
            const channels = original.match(/[a-f\d]{2}/gi).map((hex) => parseInt(hex, 16));
            return {
              expected: `rgb(${channels.join(", ")})`,
              stroke: getComputedStyle(document.querySelectorAll(".donut svg > circle")[index + 1]).stroke,
              swatch: getComputedStyle(row.querySelector("i")).backgroundColor,
            };
          }));
        expect(chartColors).toHaveLength(5);
        for (const color of chartColors) {
          expect(color.stroke).toBe(color.expected);
          expect(color.swatch).toBe(color.expected);
        }
        await expect(page.locator(".ring-svg > svg .ring-ok")).toBeAttached();
      }
    }
  }
});
