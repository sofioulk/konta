import { test, expect } from "@playwright/test";

const cents = async (locator) => {
  const text = (await locator.innerText()).replace(/[\s\u00a0\u202f]/g, "").replace(/DH$|[DC]$/g, "");
  if (/^[—–−]$/.test(text)) return 0;
  const match = /^(-?)(\d+),(\d{2})$/.exec(text);
  expect(match, `Exact monetary text: ${text}`).not.toBeNull();
  return (match[1] ? -1 : 1) * (Number(match[2]) * 100 + Number(match[3]));
};

test("reference sale and purchase reconcile reports, periods, reversal and immutable TVA", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Référence comptable B64");
  await page.getByLabel("Adresse e-mail").fill(`b64-reference-${Date.now()}@example.invalid`);
  const password = "Reference comptable isolee 2026!";
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  const registered = page.waitForResponse(r => r.url().endsWith("/api/register") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  expect((await registered).status()).toBe(201);
  const owner = (await (await registered).json()).id;
  await expect(page.getByRole("heading", { name: /Bonjour, Référence/ })).toBeVisible();
  const month = await page.getByLabel("Période", { exact: true }).inputValue();
  const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 7);
  const call = (method, ...args) => page.evaluate(async ({ method, args }) =>
    (await import("/src/services/index.js")).accountingService[method](...args), { method, args });
  const register = await call("chargerRegistre", owner);
  expect(register.comptes).toHaveLength(10);
  expect(register.journaux.map(j => j.codeJournal).sort()).toEqual(["AC", "BQ", "CA", "OD", "VE"]);
  expect(register.ecritures).toEqual([]);
  const account = number => register.comptes.find(c => c.numeroCompte === number).id;
  const draft = (code, reference, lines, period = month) => call("creerEcriture", {
    journalId: register.journaux.find(j => j.codeJournal === code).id,
    dateEcriture: `${period}-10`, datePiece: `${period}-10`, referencePiece: reference,
    libelleEcriture: reference, lignes: lines.map(([number, debitCentimes, creditCentimes]) =>
      ({ compteId: account(number), debitCentimes, creditCentimes })),
  });
  const validate = entry => call("validerEcriture", entry.id, entry.revision);
  const sale = await validate(await draft("VE", "B64-SALE", [["3421", 120000, 0], ["7111", 0, 100000], ["4455", 0, 20000]]));
  const purchase = await validate(await draft("AC", "B64-PURCHASE", [["6111", 50000, 0], ["3455", 10000, 0], ["4411", 0, 60000]]));
  const excluded = await draft("VE", "B64-EXCLUDED-DRAFT", [["3421", 99900, 0], ["7111", 0, 99900]]);
  expect(sale.numeroEcriture).toBe(1);
  expect(purchase.numeroEcriture).toBe(1);
  expect(excluded.validatedAt).toBeNull();
  const open = async (path, period = month) => {
    await page.goto(path);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    if ((await page.getByLabel("Période", { exact: true }).inputValue()).slice(0, 4) !== period.slice(0, 4))
      await page.locator(".period-year").selectOption(period.slice(0, 4));
    await page.getByLabel("Période", { exact: true }).selectOption(period);
  };
  const dashboard = async (debit, credit, net, period = month) => {
    await open("/", period);
    const values = page.locator(".summary-metric__value .number-ticker-screen");
    await expect(values).toHaveCount(3);
    expect(await cents(values.nth(0))).toBe(debit);
    expect(await cents(values.nth(1))).toBe(credit);
    expect(await cents(page.locator(".dashboard-tva__net-amount"))).toBe(net);
  };
  await dashboard(180000, 180000, 10000);
  await open("/journaux");
  await expect(page.locator(".journal-card")).toHaveCount(5);
  for (const [code, total] of [["VE", 120000], ["AC", 60000]]) {
    const card = page.locator(".journal-card").filter({ has: page.getByText(code, { exact: true }) });
    await expect(card).toContainText("1 écriture");
    expect(await cents(card.locator(".mono"))).toBe(total);
  }
  await open("/journal-comptable");
  await expect(page.locator(".journal-group")).toHaveCount(2);
  expect(await cents(page.locator("tfoot .mono").nth(0))).toBe(180000);
  expect(await cents(page.locator("tfoot .mono").nth(1))).toBe(180000);
  await expect(page.locator("tbody")).not.toContainText("B64-EXCLUDED-DRAFT");
  await open(`/grand-livre?compte=${account("3421")}`);
  expect(await cents(page.locator("tbody tr").first().locator("td").last())).toBe(0);
  expect(await cents(page.locator("tfoot tr").last().locator("th").last())).toBe(120000);
  await open("/balance-generale");
  for (const [number, debit, credit] of [["3421",120000,0],["7111",0,100000],["4455",0,20000],["6111",50000,0],["3455",10000,0],["4411",0,60000]]) {
    const cells = page.locator("tbody tr").filter({ has: page.getByRole("cell", { name: number, exact: true }) }).locator("td");
    expect(await cents(cells.nth(2))).toBe(0);
    expect(await cents(cells.nth(3))).toBe(0);
    expect(await cents(cells.nth(4))).toBe(debit);
    expect(await cents(cells.nth(5))).toBe(credit);
  }
  expect(await cents(page.locator("tfoot .mono").nth(2))).toBe(180000);
  expect(await cents(page.locator("tfoot .mono").nth(3))).toBe(180000);
  await open("/tva");
  const amounts = page.getByRole("region", { name: "Aperçu du calcul TVA" }).locator("dd.mono, dd > strong.mono");
  await expect(amounts).toHaveCount(3);
  expect(await cents(amounts.nth(0))).toBe(20000);
  expect(await cents(amounts.nth(1))).toBe(10000);
  expect(await cents(amounts.nth(2))).toBe(10000);
  await page.getByRole("button", { name: "Enregistrer le récapitulatif" }).click();
  const saved = page.waitForResponse(r => r.url().endsWith("/api/declarations-tva") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Confirmer et enregistrer" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const snapshot = await response.json();
  expect(snapshot.utilisateurId).toBe(owner);
  expect(snapshot.montantNetCentimes).toBe(10000);
  await page.keyboard.press("Escape");
  const extra = await validate(await draft("VE", "B64-EXTRA", [["3421",30000,0],["7111",0,25000],["4455",0,5000]]));
  expect(extra.numeroEcriture).toBe(2);
  await dashboard(210000, 210000, 15000);
  await open("/tva");
  expect(await cents(amounts.nth(2))).toBe(15000);
  await page.getByRole("button", { name: new RegExp(`ID ${snapshot.id}$`) }).click();
  expect(await cents(page.getByRole("dialog").locator(".tva-net-card strong.mono"))).toBe(10000);
  await page.keyboard.press("Escape");
  expect((await call("listerRecapitulatifsTva", owner)).find(s => s.id === snapshot.id)).toEqual(snapshot);
  const reversal = await call("contrepasserEcriture", sale.id, { dateEcriture:`${next}-05`,datePiece:`${next}-05`,referencePiece:"B64-REVERSAL",libelleEcriture:"B64-REVERSAL" });
  expect(reversal.contrepassationDeId).toBe(sale.id);
  expect(reversal.validatedAt).toBeNull();
  await dashboard(0, 0, 0, next);
  await validate(reversal);
  await dashboard(120000, 120000, -20000, next);
  await open(`/grand-livre?compte=${account("3421")}`, next);
  expect(await cents(page.locator("tbody tr").first().locator("td").last())).toBe(150000);
  expect(await cents(page.locator("tfoot tr").last().locator("th").last())).toBe(30000);
  await dashboard(210000, 210000, 15000);
  expect((await call("listerRecapitulatifsTva", owner)).find(s => s.id === snapshot.id)).toEqual(snapshot);
  await info.attach("accounting-reference-values", { contentType:"application/json",body:JSON.stringify({owner,month,next,sale:sale.id,purchase:purchase.id,excludedDraft:excluded.id,snapshot:snapshot.id,reversal:reversal.id,base:{debit:180000,credit:180000,collected:20000,deductible:10000,net:10000},afterAdditional:{debit:210000,credit:210000,net:15000,savedNet:10000},nextPeriod:{debit:120000,credit:120000,net:-20000,clientOpening:150000,clientClosing:30000}}) });
});
