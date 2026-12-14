import { test, expect } from "@playwright/test";

const api = process.env.API_URL;
const company = "Entreprise fixture " + "É".repeat(230);
const month = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit",
}).format(new Date());
const snapshot = {
  id: "3", utilisateurId: "8", periodeDebut: "2025-11-15", periodeFin: "2026-02-28",
  tvaCollecteeCentimes: -500, tvaDeductibleCentimes: 200,
  montantNetCentimes: -700, dateGeneration: "2026-03-01T12:00:00Z",
};
const register = {
  utilisateurId: "8",
  comptes: [
    { id: "1", numeroCompte: "5141", libelleCompte: "Banque", typeCompte: "Trésorerie" },
    { id: "2", numeroCompte: "7111", libelleCompte: "Ventes", typeCompte: "Produits" },
    { id: "3", numeroCompte: "4455", libelleCompte: "TVA facturée", typeCompte: "Passif" },
    { id: "4", numeroCompte: "3455", libelleCompte: "TVA récupérable", typeCompte: "Actif" },
  ],
  journaux: [{ id: "5", codeJournal: "BQ", libelleJournal: "Banque", typeJournal: "Trésorerie" }],
  ecritures: [{
    id: "6", utilisateurId: "8", journalId: "5", dateEcriture: `${month}-01`,
    datePiece: `${month}-01`, referencePiece: "PRINT-01", libelleEcriture: "Mouvement imprimable",
    numeroEcriture: 1, validatedAt: `${month}-01T12:00:00Z`,
    createdAt: null, updatedAt: null, contrepassationDeId: null,
    revision: "a".repeat(64),
    lignes: [
      { id: "61", compteId: "1", debitCentimes: 10000, creditCentimes: 0, ordre: 1 },
      { id: "62", compteId: "2", debitCentimes: 0, creditCentimes: 10000, ordre: 2 },
    ],
  }],
};

test("report print metadata, hidden controls and long-page layout", async ({ page }) => {
  await page.route(`${api}/api/user`, (route) => route.fulfill({
    json: { id: "8", nom: "Print fixture", email: "print@example.invalid", nomEntreprise: company },
  }));
  await page.route(`${api}/api/registre`, (route) => route.fulfill({ json: register }));
  await page.route(`${api}/api/declarations-tva`, (route) => route.fulfill({ json: [snapshot] }));

  for (const [path, selector, heading] of [
    ["/journal-comptable", ".journal-book tbody tr.journal-line", "Journal comptable"],
    ["/grand-livre", ".ledger-grid tbody tr:nth-child(2)", "Grand livre"],
    ["/balance-generale", ".balance-page tbody tr:not(.zero-row)", "Balance générale"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.locator(selector).first()).toBeVisible();
    await page.setViewportSize({ width: 703, height: 1000 });
    await page.emulateMedia({ media: "print", reducedMotion: "reduce" });
    await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
    await expect(page.locator(".print-heading")).toContainText(`KONTA — ${heading}`);
    await expect(page.locator(".print-heading")).toContainText("Entreprise fixture");
    expect(await page.locator(".print-heading p").first().evaluate((element) =>
      element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(page.locator(".print-heading time[data-print-time]")).not.toBeEmpty();
    expect(await page.locator(".print-heading time").getAttribute("datetime")).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    await expect(page.locator(".sidebar")).toBeHidden();
    await expect(page.locator(".topbar")).toBeHidden();
    await expect(page.locator(".page-head .actions")).toBeHidden();
    await expect(page.locator(".mobile-nav")).toBeHidden();
    await expect(page.locator("thead")).toHaveCSS("display", "table-header-group");
    await expect(page.locator(".table-wrap")).toHaveCSS("overflow", "visible");
    if (path === "/balance-generale") {
      await expect(page.locator("thead th").first()).toHaveCSS("padding", "6px 4px");
      await expect(page.locator("tbody td").first()).toHaveCSS("padding", "6px 4px");
    }

    // Stress pagination without changing accounting data or report calculations.
    await page.evaluate((rowSelector) => {
      const row = document.querySelector(rowSelector);
      for (let index = 0; index < 90; index++) row.parentElement.append(row.cloneNode(true));
    }, selector);
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    expect((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length).toBeGreaterThan(1);
    await page.emulateMedia({ media: "screen" });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }

  await page.goto("/tva");
  await page.getByRole("button", { name: "Consulter le récapitulatif du 15/11/2025 au 28/02/2026 · ID 3", exact: true }).click();
  await page.emulateMedia({ media: "print", reducedMotion: "reduce" });
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  const printed = page.locator(".tva-print-document");
  await expect(printed).toBeVisible();
  await expect(page.locator("#root")).toBeHidden();
  await expect(printed).toContainText("15/11/2025 au 28/02/2026");
  await expect(printed).toContainText("Généré le 01/03/2026");
  await expect(printed).toContainText("Récapitulatif comptable — ne vaut pas déclaration fiscale.");
  await expect(printed.locator("time[data-print-time]")).not.toBeEmpty();
  expect(await printed.locator("time[data-print-time]").getAttribute("datetime")).not.toBe(snapshot.dateGeneration);
  expect((await page.pdf({ format: "A4", printBackground: true })).length).toBeGreaterThan(0);
});

test("native printing identifies unavailable accounting reports", async ({ page }) => {
  await page.route(`${api}/api/user`, (route) => route.fulfill({
    json: { id: "8", nom: "Print fixture", email: "print@example.invalid", nomEntreprise: company },
  }));
  await page.route(`${api}/api/registre`, (route) => route.fulfill({
    status: 503, json: { message: "Registre indisponible." },
  }));
  for (const path of ["/journal-comptable", "/grand-livre", "/balance-generale"]) {
    await page.goto(path);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimer", exact: true })).toHaveCount(0);
    await page.emulateMedia({ media: "print" });
    await expect(page.getByText("Rapport indisponible : les données comptables ne sont pas prêtes ou doivent être vérifiées.", { exact: true })).toBeVisible();
    await expect(page.locator(".print-heading")).toBeHidden();
    await expect(page.locator("tbody")).toHaveCount(0);
    await page.emulateMedia({ media: "screen" });
  }
});
