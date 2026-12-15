export async function fillSalesEntry(page) {
  await page.getByRole("combobox", { name: "Journal", exact: true })
    .selectOption({ label: "VE — Ventes" });
  await page.getByLabel("Libellé", { exact: true })
    .fill("Vente de marchandises à crédit — TVA 20 %");
  await page.getByRole("button", { name: "Ajouter une ligne", exact: true }).click();
  for (const [line, number] of [[1, "3421"], [2, "7111"], [3, "4455"]]) {
    await page.getByRole("combobox", { name: `Compte ligne ${line}`, exact: true }).fill(number);
    await page.getByRole("listbox", { name: `Compte ligne ${line}`, exact: true })
      .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
  }
  await page.getByLabel("Débit ligne 1", { exact: true }).fill("1200");
  await page.getByLabel("Crédit ligne 2", { exact: true }).fill("1000");
  await page.getByLabel("Crédit ligne 3", { exact: true }).fill("200");
}
