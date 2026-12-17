import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import { requireIsolatedLiveTestTarget } from "../scripts/live-test-safety.mjs";

const inspectSql = (sql) => execFileSync("docker", [
  "exec", "-i", process.env.KONTA_TEST_BACKEND_CONTAINER, "php", "-r",
  String.raw`
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require 'scripts/IsolatedDatabaseGuard.php';
Konta\V2\IsolatedDatabaseGuard::assertSafe($app, false);
$pdo = $app->make('db')->connection()->getPdo();
foreach (array_filter(explode("\n", stream_get_contents(STDIN))) as $sql) {
  foreach ($pdo->query($sql)->fetchAll(PDO::FETCH_NUM) as $row) echo implode("\t", $row)."\n";
}
`,
], { input: sql, encoding: "utf8", windowsHide: true }).trim().split(/\r?\n/);

const inspectDraft = (id) => {
  if (!/^[0-9]+$/.test(id)) throw new Error("Invalid database identity");
  const sql = `SELECT COUNT(*), COALESCE(SUM(validated_at IS NULL), 0), COALESCE(SUM(numero_ecriture IS NULL), 0) FROM entries WHERE id = ${id};\nSELECT COUNT(*) FROM entry_lines WHERE entry_id = ${id};\n`;
  return inspectSql(sql);
};
const inspectValidatedPair = (originalId, reversalId) => {
  if (![originalId, reversalId].every((id) => /^[0-9]+$/.test(id)))
    throw new Error("Invalid database identity");
  const sql = `SELECT id, COALESCE(contrepassation_de_id, 0), numero_ecriture, validated_at IS NOT NULL FROM entries WHERE id IN (${originalId}, ${reversalId}) ORDER BY id;\n`;
  return inspectSql(sql);
};
const readEntryInSession = (page, id) => page.evaluate(async ({ url }) => {
  const response = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
  return { status: response.status, entry: await response.json() };
}, { url: `${process.env.API_URL}/api/ecritures/${id}` });

test("isolated draft CRUD and explicit stale revision review", async ({ page, context }) => {
  await requireIsolatedLiveTestTarget();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Integration Brouillon");
  await page.getByLabel("Adresse e-mail").fill(`draft-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
  await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour, Integration/ })).toBeVisible();

  await page.goto("/comptes");
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("8123");
  await page.getByLabel("Libellé du compte").fill("Compte synthétique de vérification");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: "Détail 8123" })).toBeVisible();

  await page.goto("/ecritures/nouvelle");
  const reference = `DRAFT-${Date.now()}`;
  await page.getByLabel("Référence de pièce").fill(reference);
  await page.getByLabel("Libellé", { exact: true }).fill("Brouillon initial");
  for (const [line, number] of [[1, "8123"], [2, "7111"]]) {
    await page.getByRole("combobox", { name: `Compte ligne ${line}` }).fill(number);
    await page.getByRole("listbox", { name: `Compte ligne ${line}` })
      .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
  }
  const firstAccount = page.getByRole("combobox", { name: "Compte ligne 1" });
  await firstAccount.click();
  await expect(page.getByRole("listbox", { name: "Compte ligne 1" }).getByRole("option").first()).toBeVisible();
  await firstAccount.fill("synthetique");
  await expect(page.getByRole("listbox", { name: "Compte ligne 1" }).getByRole("option", { name: /^8123\b/ })).toBeVisible();
  await firstAccount.press("Escape");
  await expect(firstAccount).toHaveValue(/8123/);
  await page.getByLabel("Débit ligne 1").fill("10");
  await page.getByLabel("Crédit ligne 2").fill("10");
  let releaseCreate;
  const createGate = new Promise((resolve) => { releaseCreate = resolve; });
  await page.route("**/api/ecritures", async (route) => {
    if (route.request().method() === "POST") await createGate;
    await route.continue();
  });
  const createdResponse = page.waitForResponse((response) => response.url().endsWith("/api/ecritures") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page.getByLabel("Libellé", { exact: true })).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Compte ligne 1" })).toBeDisabled();
  releaseCreate();
  const created = await (await createdResponse).json();
  await page.unroute("**/api/ecritures");
  expect(created).toMatchObject({ referencePiece: reference, validatedAt: null, numeroEcriture: null });
  expect(created.lignes).toHaveLength(2);
  expect(inspectDraft(created.id)).toEqual(["1\t1\t1", "2"]);
  await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();
  await page.getByRole("button", { name: "Rechercher (Ctrl+K ou Commande+K)" }).click();
  await page.getByRole("combobox", { name: "Rechercher une commande" }).fill(reference);
  await expect(page.getByRole("option", { name: new RegExp(reference) })).toBeVisible();
  await page.getByRole("dialog").press("Escape");
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();

  await page.getByRole("link", { name: `Modifier le brouillon ${created.id}` }).click();
  await page.getByLabel("Libellé", { exact: true }).fill("Ma saisie conservée");
  const other = await context.newPage();
  await other.goto(`/ecritures/${created.id}/modifier`);
  await other.getByLabel("Libellé", { exact: true }).fill("Modification concurrente");
  const otherResponse = other.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "PUT");
  await other.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const concurrent = await (await otherResponse).json();
  expect(concurrent.revision).not.toBe(created.revision);
  await other.close();

  const staleResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  expect((await staleResponse).status()).toBe(412);
  await expect(page.getByText("Ce brouillon a été modifié depuis votre dernière vérification.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Libellé", { exact: true })).toHaveValue("Ma saisie conservée");
  await page.getByRole("button", { name: "J’ai vérifié la version actualisée et souhaite conserver ma saisie", exact: true }).click();
  const reconciledResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const reconciled = await (await reconciledResponse).json();
  expect(reconciled.revision).not.toBe(concurrent.revision);
  expect(reconciled.libelleEcriture).toBe("Ma saisie conservée");
  expect(inspectDraft(created.id)).toEqual(["1\t1\t1", "2"]);

  await expect(page.getByRole("row").filter({ hasText: reference })).toBeVisible();
  await page.getByRole("row").filter({ hasText: reference }).getByRole("button", { name: "Brouillon" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer", exact: true }).click();
  const updateTab = await context.newPage();
  await updateTab.goto(`/ecritures/${created.id}/modifier`);
  await updateTab.getByLabel("Libellé", { exact: true }).fill("Modification avant suppression");
  await updateTab.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(updateTab.getByRole("heading", { name: "Écritures" })).toBeVisible();
  await updateTab.close();
  const staleDelete = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "DELETE");
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer la suppression" }).click();
  expect((await staleDelete).status()).toBe(412);
  await expect(page.getByRole("dialog")).toContainText("Modification avant suppression");
  await page.getByRole("dialog").getByRole("button", { name: "J’ai vérifié les données actualisées", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer", exact: true }).click();
  const deletedResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "DELETE");
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer la suppression" }).click();
  expect((await deletedResponse).status()).toBe(204);
  await expect(page.getByRole("row").filter({ hasText: reference })).toHaveCount(0);
  expect(inspectDraft(created.id)).toEqual(["0\t0\t0", "0"]);
});

test("new account protection preserves an editable label after conflict", async ({ page, context }, testInfo) => {
  await requireIsolatedLiveTestTarget();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Protection Synthétique");
  await page.getByLabel("Adresse e-mail").fill(`protection-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
  await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour, Protection/ })).toBeVisible();
  await page.goto("/comptes");
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("8123");
  await page.getByLabel("Libellé du compte").fill("Compte libre");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: "Détail 8123" }).click();
  await page.getByLabel("Numéro de compte").fill("8124");
  await page.getByLabel("Libellé du compte").fill("Libellé conservé");

  const other = await context.newPage();
  const requests = new Map();
  const browserErrors = [];
  let collecting = true;
  const onRequest = (request) => {
    if ((request.method() === "POST" && request.url() === `${process.env.API_URL}/api/ecritures`) ||
        (request.method() === "GET" && request.url() === `${process.env.API_URL}/api/registre`)) {
      requests.set(request, { method: request.method(), endpoint: new URL(request.url()).pathname,
        startedAt: new Date().toISOString(), state: "pending", status: null, code: null });
    }
  };
  const onResponse = (response) => {
    const summary = requests.get(response.request());
    if (summary) Object.assign(summary, { state: "http-response", status: response.status() });
  };
  const onFinished = async (request) => {
    const summary = requests.get(request);
    if (!summary) return;
    summary.finishedAt = new Date().toISOString();
    if (request.method() !== "POST") return;
    summary.bodyRead = "pending";
    try {
      const response = await request.response();
      const body = await response.json();
      if (!collecting) return;
      summary.bodyRead = "complete";
      summary.code = typeof body.code === "string" ? body.code : null;
      summary.validationErrors = body.errors ?? null;
      if (response.status() === 201) summary.entry = {
        id: body.id, validatedAt: body.validatedAt, numeroEcriture: body.numeroEcriture,
        lineCount: Array.isArray(body.lignes) ? body.lignes.length : null,
      };
    } catch { if (collecting) summary.bodyRead = "unavailable"; }
  };
  const onFailed = (request) => {
    const summary = requests.get(request);
    if (summary) Object.assign(summary, { state: "transport-failure", failure: request.failure()?.errorText ?? null });
  };
  const onPageError = (error) => browserErrors.push({ name: error.name, message: error.message });
  other.on("request", onRequest);
  other.on("response", onResponse);
  other.on("requestfinished", onFinished);
  other.on("requestfailed", onFailed);
  other.on("pageerror", onPageError);
  try {
    await other.goto("/ecritures/nouvelle");
    await other.getByLabel("Libellé", { exact: true }).fill("Référence temporaire du compte");
    for (const [line, number] of [[1, "8123"], [2, "7111"]]) {
      await other.getByRole("combobox", { name: `Compte ligne ${line}` }).fill(number);
      await other.getByRole("listbox", { name: `Compte ligne ${line}` })
        .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
    }
    await other.getByLabel("Débit ligne 1").fill("1");
    await other.getByLabel("Crédit ligne 2").fill("1");
    const entryCreated = other.waitForResponse((response) => response.url().endsWith("/api/ecritures") && response.request().method() === "POST");
    await other.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    const entryResponse = await entryCreated;
    expect(entryResponse.status()).toBe(201);
    await entryResponse.finished();
    await expect(other.getByRole("heading", { name: "Écritures" })).toBeVisible();
  } catch (error) {
    try {
      const tabState = (tab) => tab.evaluate(() => {
        const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
        const text = (selector) => [...document.querySelectorAll(selector)].filter(visible).map((element) => element.textContent.trim());
        const focused = document.activeElement;
        return {
          headings: text("main h1, main h2"), alerts: text('[role="alert"]'),
          statuses: text('[role="status"]'), fieldErrors: text("main .field-error"),
          invalidFields: [...document.querySelectorAll('main [aria-invalid="true"]')].filter(visible).map((element) => element.id || element.getAttribute("aria-label")),
          submitDisabled: document.querySelector('button[aria-label="Enregistrer le brouillon"]')?.disabled ?? null,
          journal: document.querySelector('select[aria-label="Journal"]')?.value ?? null,
          accounts: [...document.querySelectorAll('input[role="combobox"][aria-label^="Compte ligne"]')].map((element) => element.value),
          focusedElement: focused?.id || focused?.getAttribute("aria-label") || focused?.tagName,
          visibility: document.visibilityState, hasFocus: document.hasFocus(),
          reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        };
      }).then((state) => ({ url: tab.url(), ...state }), () => ({ url: tab.url(), state: "unavailable" }));
      await testInfo.attach("account-conflict-diagnostics", { contentType: "application/json",
        body: JSON.stringify({ requests: [...requests.values()],
          entryPostObserved: [...requests.values()].some((request) => request.method === "POST"),
          browserErrors, originalTab: await tabState(page), entryTab: await tabState(other) }, null, 2) });
    } catch { /* Diagnostics must never replace the original failure. */ }
    throw error;
  } finally {
    collecting = false;
    other.off("request", onRequest);
    other.off("response", onResponse);
    other.off("requestfinished", onFinished);
    other.off("requestfailed", onFailed);
    other.off("pageerror", onPageError);
  }
  await other.close();

  const conflictResponse = page.waitForResponse((response) => response.url().includes("/api/comptes/") && response.request().method() === "PUT");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  expect((await conflictResponse).status()).toBe(409);
  await page.getByRole("dialog").getByRole("button", { name: "Actualiser les données et conserver ma saisie", exact: true }).click();
  await expect(page.getByLabel("Numéro de compte")).toHaveValue("8124");
  await expect(page.getByLabel("Libellé du compte")).toHaveValue("Libellé conservé");
  await page.getByRole("dialog").getByRole("button", { name: "Reprendre les valeurs protégées", exact: true }).click();
  await expect(page.getByLabel("Numéro de compte")).toHaveValue("8123");
  await expect(page.getByLabel("Numéro de compte")).toBeDisabled();
  await expect(page.getByLabel("Libellé du compte")).toHaveValue("Libellé conservé");
  await expect(page.getByLabel("Libellé du compte")).toBeEnabled();
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("row").filter({ hasText: "8123" })).toContainText("Libellé conservé");
});

test("ordinary draft requires a document, explicit validation and stale revision review", async ({ page, context }) => {
  await requireIsolatedLiveTestTarget();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Validation Synthétique");
  await page.getByLabel("Adresse e-mail").fill(`validation-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
  await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour, Validation/ })).toBeVisible();

  await page.goto("/comptes");
  await page.getByRole("button", { name: "Nouveau compte" }).click();
  await page.getByLabel("Numéro de compte").fill("8123");
  await page.getByLabel("Libellé du compte").fill("Compte de validation synthétique");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: "Détail 8123" })).toBeVisible();

  await page.goto("/ecritures/nouvelle");
  const label = `Validation synthétique ${Date.now()}`;
  await page.getByLabel("Libellé", { exact: true }).fill(label);
  for (const [line, number] of [[1, "8123"], [2, "7111"]]) {
    await page.getByRole("combobox", { name: `Compte ligne ${line}` }).fill(number);
    await page.getByRole("listbox", { name: `Compte ligne ${line}` })
      .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
  }
  await page.getByLabel("Débit ligne 1").fill("10");
  await page.getByLabel("Crédit ligne 2").fill("10");
  const createResponse = page.waitForResponse((response) => response.url().endsWith("/api/ecritures") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const created = await (await createResponse).json();
  expect(created).toMatchObject({ referencePiece: null, datePiece: null, validatedAt: null, numeroEcriture: null });
  expect(inspectDraft(created.id)).toEqual(["1\t1\t1", "2"]);
  await expect(page.getByRole("heading", { name: "Écritures", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Journaux", exact: true }).first().click();
  await expect(page.locator(".journal-card").filter({ hasText: "Ventes" })).toContainText("0 écriture");
  await page.getByRole("link", { name: "Écritures", exact: true }).first().click();
  let row = page.getByRole("row").filter({ hasText: label });
  await row.getByRole("button", { name: "Brouillon" }).click();
  const detail = page.getByRole("dialog");
  await expect(detail).toContainText("la référence de pièce et la date de pièce");
  await expect(detail.getByRole("button", { name: "Valider l’écriture" })).toHaveCount(0);
  await detail.getByRole("button", { name: "Renseigner les informations de la pièce", exact: true }).click();
  const documentReference = `VAL-${Date.now()}`;
  const documentDate = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Casablanca", day: "2-digit", month: "2-digit", year: "numeric",
  }).format(new Date());
  await page.getByLabel("Référence de pièce").fill(documentReference);
  await page.getByLabel("Date de pièce", { exact: true }).fill(documentDate);
  const documentResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const documented = await (await documentResponse).json();
  await expect(page.getByRole("heading", { name: "Écritures" })).toBeVisible();
  row = page.getByRole("row").filter({ hasText: documentReference });
  await row.getByRole("button", { name: "Brouillon" }).click();
  await detail.getByRole("button", { name: "Valider l’écriture" }).click();
  await expect(detail).toContainText("Après validation, cette écriture recevra un numéro définitif");
  await detail.getByRole("button", { name: "Annuler" }).click();
  await expect(detail).toContainText("Brouillon · non comptabilisé");
  expect(inspectDraft(created.id)).toEqual(["1\t1\t1", "2"]);

  await detail.getByRole("button", { name: "Valider l’écriture" }).click();
  const other = await context.newPage();
  await other.goto(`/ecritures/${created.id}/modifier`);
  await other.getByLabel("Libellé", { exact: true }).fill("Version concurrente examinée");
  const updateResponse = other.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}`) && response.request().method() === "PUT");
  await other.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const updated = await (await updateResponse).json();
  await other.close();
  const staleResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}/valider`));
  await detail.getByRole("button", { name: "Confirmer la validation" }).click();
  const stale = await staleResponse;
  expect(stale.status()).toBe(412);
  expect(stale.request().headers()["if-match"]).toBe(`"${documented.revision}"`);
  await expect(detail).toContainText("Version concurrente examinée");
  await expect(detail.getByRole("button", { name: "Confirmer la validation" })).toHaveCount(0);
  await detail.getByRole("button", { name: "J’ai vérifié les données actualisées", exact: true }).click();
  await detail.getByRole("button", { name: "Valider l’écriture" }).click();
  const validateResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${created.id}/valider`) && response.status() === 200);
  await detail.getByRole("button", { name: "Confirmer la validation" }).click();
  const validation = await validateResponse;
  expect(validation.request().headers()["if-match"]).toBe(`"${updated.revision}"`);
  expect(validation.request().postData()).toBeFalsy();
  const validated = await validation.json();
  expect(validated.numeroEcriture).toBe(1);
  expect(validated.validatedAt).toBeTruthy();
  await expect(detail).toContainText("VE-000001");
  await expect(detail).toContainText("Validée le");
  await expect(detail.getByRole("button", { name: "Valider l’écriture" })).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "Supprimer" })).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "Modifier l’écriture" })).toHaveCount(0);
  expect(inspectDraft(created.id)).toEqual(["1\t0\t0", "2"]);
  await detail.getByRole("button", { name: "Fermer" }).click();
  await expect(row).toContainText("VE-000001");
  await expect(row).toContainText("Validée");
  await expect(row.getByRole("link", { name: `Modifier le brouillon ${created.id}` })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: documentReference })).toContainText("VE-000001");
  await page.goto("/journaux");
  await expect(page.locator(".journal-card").filter({ hasText: "Ventes" })).toContainText("1 écriture");
  await expect(page.locator(".journal-card").filter({ hasText: "Ventes" })).toContainText("10,00 DH");
  await page.goto("/comptes");
  await page.getByRole("button", { name: "Détail 8123" }).click();
  await expect(page.getByLabel("Numéro de compte")).toBeDisabled();
  await expect(page.getByLabel("Libellé du compte")).toBeDisabled();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Supprimer" })).toHaveCount(0);
});

test("linked reversal draft stays separate, editable only as metadata, and validates across months", async ({ page }) => {
  await requireIsolatedLiveTestTarget();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Contrepassation Synthétique");
  await page.getByLabel("Adresse e-mail").fill(`reversal-${Date.now()}@example.ma`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("KontaSecure2026!");
  await page.getByLabel("Confirmer le mot de passe").fill("KontaSecure2026!");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour, Contrepassation/ })).toBeVisible();

  const current = new Date();
  const originalMonth = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit" }).format(current);
  const [year, month] = originalMonth.split("-").map(Number);
  const nextMonth = `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}`;
  const nextDate = `${nextMonth}-06`;
  const nextDateFr = `06/${nextMonth.slice(5, 7)}/${nextMonth.slice(0, 4)}`;
  const selectPeriod = async (value) => {
    await page.getByLabel("Année").selectOption(value.slice(0, 4));
    await page.getByLabel("Période").selectOption(value);
  };
  const todayFr = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "2-digit", year: "numeric" }).format(current);
  const originalRef = `ORIG-${Date.now()}`;
  await page.goto("/ecritures/nouvelle");
  await page.getByLabel("Référence de pièce").fill(originalRef);
  await page.getByLabel("Date de pièce", { exact: true }).fill(todayFr);
  await page.getByLabel("Libellé", { exact: true }).fill("Vente synthétique à contrepasser");
  for (const [line, number] of [[1, "3421"], [2, "7111"]]) {
    await page.getByRole("combobox", { name: `Compte ligne ${line}` }).fill(number);
    await page.getByRole("listbox", { name: `Compte ligne ${line}` })
      .getByRole("option", { name: new RegExp(`^${number}\\b`) }).click();
  }
  await page.getByLabel("Débit ligne 1").fill("10");
  await page.getByLabel("Crédit ligne 2").fill("10");
  const createResponse = page.waitForResponse((response) => response.url().endsWith("/api/ecritures") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const originalDraft = await (await createResponse).json();
  await expect(page.getByRole("heading", { name: "Écritures" })).toBeVisible();
  await page.getByRole("button", { name: "Rechercher (Ctrl+K ou Commande+K)" }).click();
  await page.getByRole("combobox", { name: "Rechercher une commande" }).fill(originalRef);
  await page.getByRole("option", { name: new RegExp(originalRef) }).click();
  await expect(page).toHaveURL(new RegExp(`/ecritures/${originalDraft.id}/modifier$`));
  await page.goto(`/ecritures?detail=${originalDraft.id}`);
  const detail = page.getByRole("dialog");
  await detail.getByRole("button", { name: "Valider l’écriture" }).click();
  const originalValidation = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${originalDraft.id}/valider`));
  await detail.getByRole("button", { name: "Confirmer la validation" }).click();
  const originalResponse = await originalValidation;
  expect(originalResponse.status()).toBe(200);
  const original = await originalResponse.json();
  await expect(detail).toContainText("VE-000001");

  await detail.getByRole("button", { name: "Contrepasser" }).click();
  await expect(page.getByRole("heading", { name: "Créer une contrepassation" })).toBeVisible();
  await expect(page.getByLabel("Journal")).toHaveValue(/./);
  expect(await page.getByLabel("Journal").locator("option:checked").textContent()).toMatch(/^OD/);
  await page.getByLabel("Date comptable", { exact: true }).fill(nextDateFr);
  const reverseRequest = page.waitForRequest((request) => request.url().endsWith(`/api/ecritures/${original.id}/contrepasser`));
  const reverseResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${original.id}/contrepasser`));
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Créer le brouillon de contrepassation" }).click();
  const request = await reverseRequest;
  expect(Object.keys(request.postDataJSON()).sort()).toEqual(["dateEcriture", "datePiece", "journalId", "libelleEcriture", "referencePiece"].sort());
  const createdResponse = await reverseResponse;
  expect(createdResponse.status()).toBe(201);
  const reversal = await createdResponse.json();
  expect(reversal).toMatchObject({ contrepassationDeId: original.id, validatedAt: null, numeroEcriture: null, dateEcriture: nextDate });
  expect(reversal.id).not.toBe(original.id);
  expect(reversal.lignes.map((line) => [line.compteId, line.debitCentimes, line.creditCentimes, line.ordre]))
    .toEqual(original.lignes.map((line) => [line.compteId, line.creditCentimes, line.debitCentimes, line.ordre]));
  const originalAfter = await readEntryInSession(page, original.id);
  expect(originalAfter.status).toBe(200);
  expect(originalAfter.entry).toEqual(original);

  await expect(detail).toContainText("Brouillon de contrepassation");
  await expect(detail).toContainText("Écriture d’origine");
  await detail.getByRole("button", { name: "VE-000001" }).click();
  await expect(detail).toContainText("contrepassation en cours");
  await expect(detail.getByRole("button", { name: "Contrepasser" })).toHaveCount(0);
  await detail.getByRole("button", { name: "Voir le brouillon" }).click();
  await expect(detail).toContainText("Brouillon de contrepassation");
  await detail.getByRole("button", { name: "Fermer" }).click();
  await page.goto("/journaux");
  await selectPeriod(nextMonth);
  await expect(page.locator(".journal-card").filter({ hasText: "Opérations diverses" })).toContainText("0 écriture");

  await page.goto(`/ecritures?detail=${reversal.id}`);
  await detail.getByRole("button", { name: "Renseigner les informations de la pièce", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Modifier le brouillon de contrepassation" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Compte ligne 1" })).toBeDisabled();
  await expect(page.getByLabel("Crédit ligne 1")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Ajouter une ligne" })).toHaveCount(0);
  await page.getByLabel("Journal").selectOption({ label: "BQ — Banque" });
  await page.getByLabel("Date comptable", { exact: true }).fill(nextDateFr);
  await page.getByLabel("Libellé", { exact: true }).fill("Contrepassation corrigée");
  await page.getByLabel("Référence de pièce").fill(`REV-EDIT-${Date.now()}`);
  await page.getByLabel("Date de pièce", { exact: true }).fill(nextDateFr);
  const editResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${reversal.id}`) && response.request().method() === "PUT");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  const edit = await editResponse;
  expect(edit.status()).toBe(200);
  expect(edit.request().headers()["if-match"]).toBe(`"${reversal.revision}"`);
  expect(Object.keys(edit.request().postDataJSON()).sort()).toEqual(["dateEcriture", "datePiece", "journalId", "libelleEcriture", "referencePiece"].sort());
  const edited = await edit.json();
  expect(edited.lignes).toEqual(reversal.lignes);
  await expect(page.getByRole("heading", { name: "Écritures" })).toBeVisible();
  await page.getByRole("button", { name: "Rechercher (Ctrl+K ou Commande+K)" }).click();
  await page.getByRole("combobox", { name: "Rechercher une commande" }).fill("Contrepassation corrigée");
  await page.getByRole("option", { name: /Contrepassation corrigée/ }).click();
  await expect(page.getByRole("heading", { name: "Modifier le brouillon de contrepassation" })).toBeVisible();
  await page.goto(`/ecritures?detail=${reversal.id}`);
  await detail.getByRole("button", { name: "Supprimer" }).click();
  const deleteResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${reversal.id}`) && response.request().method() === "DELETE");
  await detail.getByRole("button", { name: "Confirmer la suppression" }).click();
  const deletion = await deleteResponse;
  expect(deletion.status()).toBe(204);
  expect(deletion.request().headers()["if-match"]).toBe(`"${edited.revision}"`);
  await page.goto(`/ecritures?detail=${original.id}`);
  await expect(detail).toContainText("Validée · non modifiable");
  await expect(detail.getByRole("button", { name: "Contrepasser" })).toBeVisible();
  expect((await readEntryInSession(page, original.id)).entry).toEqual(original);

  await detail.getByRole("button", { name: "Contrepasser" }).click();
  await page.getByLabel("Date comptable", { exact: true }).fill(nextDateFr);
  await page.getByLabel("Référence de pièce").fill(`REV-FINAL-${Date.now()}`);
  await page.getByLabel("Date de pièce", { exact: true }).fill(nextDateFr);
  const replaceResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${original.id}/contrepasser`));
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Créer le brouillon de contrepassation" }).click();
  const replacementRequest = await replaceResponse;
  expect(replacementRequest.status()).toBe(201);
  const replacement = await replacementRequest.json();
  expect(replacement.id).not.toBe(reversal.id);
  await expect(detail).toContainText("Brouillon de contrepassation");
  await detail.getByRole("button", { name: "Valider l’écriture" }).click();
  const validationResponse = page.waitForResponse((response) => response.url().endsWith(`/api/ecritures/${replacement.id}/valider`));
  await detail.getByRole("button", { name: "Confirmer la validation" }).click();
  const validatedResponse = await validationResponse;
  expect(validatedResponse.status()).toBe(200);
  const validated = await validatedResponse.json();
  expect(validated).toMatchObject({ contrepassationDeId: original.id, numeroEcriture: 1 });
  expect(validated.validatedAt).toBeTruthy();
  await expect(detail).toContainText("OD-000001");
  await expect(detail.getByRole("button", { name: "Modifier l’écriture" })).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "Supprimer" })).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "Contrepasser" })).toBeVisible();
  expect(inspectValidatedPair(original.id, validated.id)).toEqual([
    `${original.id}\t0\t1\t1`, `${validated.id}\t${original.id}\t1\t1`,
  ]);

  await detail.getByRole("button", { name: "VE-000001" }).click();
  await expect(detail).toContainText("Contrepassée");
  await expect(detail.getByRole("button", { name: "Contrepasser" })).toHaveCount(0);
  await detail.getByRole("button", { name: "OD-000001" }).click();
  await expect(detail).toContainText("Contrepassation validée");
  await detail.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Rechercher (Ctrl+K ou Commande+K)" }).click();
  await page.getByRole("combobox", { name: "Rechercher une commande" }).fill(originalRef);
  await page.getByRole("option", { name: new RegExp(originalRef) }).click();
  await expect(detail).toContainText("Contrepassée");
  await expect(detail.getByRole("button", { name: "Modifier l’écriture" })).toHaveCount(0);
  await detail.getByRole("button", { name: "Fermer" }).click();
  await page.goto(`/ecritures?journal=VE&detail=${original.id}`);
  await detail.getByRole("button", { name: "OD-000001" }).click();
  await expect(page).toHaveURL(new RegExp(`journal=VE.*detail=${validated.id}`));
  await expect(detail).toContainText("Contrepassation validée");
  await detail.getByRole("button", { name: "Fermer" }).click();
  await page.goto("/journaux");
  await selectPeriod(nextMonth);
  await expect(page.locator(".journal-card").filter({ hasText: "Opérations diverses" })).toContainText("1 écriture");
  await expect(page.locator(".journal-card").filter({ hasText: "Opérations diverses" })).toContainText("10,00 DH");
  await selectPeriod(originalMonth);
  await expect(page.locator(".journal-card").filter({ hasText: "Ventes" })).toContainText("1 écriture");
  await expect(page.locator(".journal-card").filter({ hasText: "Ventes" })).toContainText("10,00 DH");
});
