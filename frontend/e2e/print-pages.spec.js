import { test, expect } from "@playwright/test";

test("les quatre états imprimables gardent leurs pages longues", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bonjour, Karim" }),
  ).toBeVisible();

  for (const [label, selector] of [
    ["Journal comptable", ".journal-book tbody tr.journal-line"],
    ["Grand livre", ".ledger-grid tbody tr:last-child"],
    ["Balance", ".balance-page tbody tr:first-child"],
    ["TVA", ".tax-preview .tax-line"],
  ]) {
    await page.getByRole("link", { name: label, exact: true }).first().click();
    const heading =
      label === "Balance"
        ? "Balance générale"
        : label === "TVA"
          ? "TVA et déclarations"
          : label;
    await expect(page.locator("main.content h1")).toHaveText(heading);
    if (label === "TVA") {
      await page
        .getByRole("button", { name: "Générer un récapitulatif" })
        .click();
    }
    await expect(page.locator(selector).first()).toBeVisible();
    await page.evaluate((rowSelector) => {
      const row = document.querySelector(rowSelector);
      for (let index = 0; index < 90; index++) {
        row.parentElement.append(row.cloneNode(true));
      }
    }, selector);
    const pdf = await page.pdf({
      path: info.outputPath(`impression-${label}.pdf`),
      format: "A4",
      printBackground: true,
    });
    const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? [];
    expect(
      pages.length,
      `${label} doit s’imprimer sur plusieurs pages`,
    ).toBeGreaterThan(1);
  }
});
