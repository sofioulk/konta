import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import { requireIsolatedLiveTestTarget } from "../scripts/live-test-safety.mjs";

const tag = Date.now().toString(16);
const emails = [`phase2-auth-${tag}-a@example.invalid`, `phase2-auth-${tag}-b@example.invalid`];
const password = "Une phrase 🌿 sûre pour Konta 2026!";

test.afterAll(async () => {
  await requireIsolatedLiveTestTarget();
  // Delete only this test's private, empty synthetic workspaces after validating the target.
  execFileSync("docker", ["exec", "-i", "--workdir", "/var/www/html",
    process.env.KONTA_TEST_BACKEND_CONTAINER, "php", "-r", String.raw`
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require 'scripts/IsolatedDatabaseGuard.php';
Konta\V2\IsolatedDatabaseGuard::assertSafe($app, false);
$emails = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
if (!is_array($emails) || count($emails) !== 2) throw new RuntimeException('Invalid fixture scope');
foreach ($emails as $email) {
    if (!is_string($email) || !preg_match('/^phase2-auth-[a-f0-9]+-[ab]@example\.invalid$/D', $email))
        throw new RuntimeException('Invalid fixture identity');
}
Illuminate\Support\Facades\DB::transaction(function () use ($emails) {
    foreach ($emails as $email) {
        $id = Illuminate\Support\Facades\DB::table('users')->where('email', $email)->value('id');
        if ($id === null) continue;
        foreach (['entries', 'vat_snapshots'] as $table) {
            if (Illuminate\Support\Facades\DB::table($table)->where('user_id', $id)->exists())
                throw new RuntimeException('Refusing cleanup of nonempty workspace');
        }
        foreach (['accounts', 'journals', 'sessions'] as $table)
            Illuminate\Support\Facades\DB::table($table)->where('user_id', $id)->delete();
        Illuminate\Support\Facades\DB::table('users')->where('id', $id)->where('email', $email)->delete();
    }
});
`,
  ], { input: JSON.stringify(emails), encoding: "utf8", windowsHide: true });
});

test("auth : Unicode, profil privé, changement d'onglet et reprise du logout", async ({ page, context }) => {
  await requireIsolatedLiveTestTarget();
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inscription");
  const passwordInput = page.getByLabel("Mot de passe", { exact: true });
  const showPassword = page.getByRole("button", { name: "Afficher le mot de passe" });
  await expect(passwordInput).toHaveAttribute("type", "password");
  expect(await passwordInput.evaluate((input) => input.labels?.length)).toBe(1);
  await showPassword.click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Masquer le mot de passe" })).toBeFocused();
  await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
  await expect(passwordInput).toHaveAttribute("type", "password");
  expect(await page.getByLabel("Confirmer le mot de passe").evaluate((input) => input.labels?.length)).toBe(1);
  const unicodeName = "😀".repeat(255);
  await page.getByLabel("Nom complet").fill(unicodeName);
  await expect(page.getByLabel("Nom complet")).toHaveValue(unicodeName);
  await page.getByLabel("Adresse e-mail").fill(emails[0]);
  await page.getByLabel("Mot de passe", { exact: true }).fill("Mot trop court");
  await page.getByLabel("Confirmer le mot de passe").fill("Mot trop court");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill("Confirmation différente");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByLabel("Confirmer le mot de passe")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  const registered = page.waitForResponse((r) => r.url().endsWith("/api/register") && r.request().method() === "POST");
  const authenticationRequests = [];
  const recordAuthentication = (request) => {
    const path = new URL(request.url()).pathname;
    if (["/sanctum/csrf-cookie", "/api/register", "/api/login"].includes(path))
      authenticationRequests.push(`${request.method()} ${path}`);
  };
  page.on("request", recordAuthentication);
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    const response = await registered;
    expect(response.status()).toBe(201);
    const first = await response.json();
    expect(first.nom).toBe(unicodeName);
    const form = page.locator("form.auth-card");
    await expect(form).toHaveClass(/dissolving/);
    await expect(form).toHaveAttribute("inert", "");
    await expect(form.locator('button[type="submit"]')).toHaveText("Créer mon compte");
    await expect(form.locator('button[type="submit"]')).toBeDisabled();
    await expect(page.locator(".particle-flight")).toHaveCount(1);
    await expect(page.locator(".particle-flight circle")).toHaveCount(170);
    await form.locator('input[type="email"]').evaluate((input) => input.focus());
    expect(await form.evaluate((element) => element.contains(document.activeElement))).toBe(false);
    await page.keyboard.press("Tab");
    expect(await form.evaluate((element) => element.contains(document.activeElement))).toBe(false);
    await page.keyboard.press("Enter");
    await form.evaluate((element) => element.requestSubmit());
    await page.clock.runFor(719);
    await expect(page).toHaveURL(/\/inscription$/);
    expect(authenticationRequests).toEqual(["GET /sanctum/csrf-cookie", "POST /api/register"]);
    await page.clock.runFor(1);
    await expect(page).toHaveURL(/\/$/);
  } finally {
    page.off("request", recordAuthentication);
    await page.clock.resume();
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".particle-flight")).toHaveCount(0);
  await page.goto("/parametres");
  await expect(page.getByLabel("Adresse e-mail")).toHaveAttribute("readonly", "");
  await page.getByLabel("Nom complet").fill("Élodie Example");
  const company = "🏡".repeat(255);
  await page.getByLabel("Nom de l’entreprise", { exact: false }).fill(company);
  const updated = page.waitForResponse((r) => r.url().endsWith("/api/user") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  expect((await updated).status()).toBe(200);
  await expect(page.getByText("Profil enregistré.")).toBeVisible();
  await expect(page.getByLabel("Nom de l’entreprise", { exact: false })).toHaveValue(company);
  await expect(page.locator(".breadcrumbs > span").first()).toHaveAttribute("title", company);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator(".topbar").evaluate((bar) => {
    const bounds = bar.getBoundingClientRect();
    return [...bar.querySelector(".top-actions").children].every((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= bounds.left && rect.right <= bounds.right;
    });
  })).toBe(true);

  const other = await context.newPage();
  await other.emulateMedia({ reducedMotion: "reduce" });
  await other.goto("/parametres");
  await expect(other.getByLabel("Adresse e-mail")).toHaveValue(emails[0]);
  await other.getByRole("button", { name: "Déconnexion", exact: true }).first().click();
  await expect(other).toHaveURL(/\/connexion$/);
  await expect(other.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  await other.goto("/inscription");
  await other.getByLabel("Nom complet").fill("Compte B");
  await other.getByLabel("Adresse e-mail").fill(emails[1]);
  await other.getByLabel("Mot de passe", { exact: true }).fill(password);
  await other.getByLabel("Confirmer le mot de passe").fill(password);
  await other.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(other).toHaveURL(/\/$/);

  // The first tab still intends account A; the shared browser cookie now belongs to B.
  await page.getByLabel("Nom complet").fill("Stale tab must not update B");
  const refused = page.waitForResponse((r) => r.url().endsWith("/api/user") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  const rejection = await refused;
  expect(rejection.status()).toBe(409);
  expect((await rejection.json()).code).toBe("SESSION_CHANGED");
  await expect(page.getByRole("button", { name: "Continuer avec le compte connecté" })).toBeVisible();
  await page.getByRole("button", { name: "Continuer avec le compte connecté" }).click();
  await expect(page.getByLabel("Adresse e-mail")).toHaveValue(emails[1]);
  await expect(page.getByLabel("Nom complet")).toHaveValue("Compte B");

  await other.route("**/api/logout", (route) => route.abort("failed"));
  await other.getByRole("button", { name: "Déconnexion", exact: true }).first().click();
  await expect(other.getByRole("alert")).toContainText("Déconnexion non confirmée. L’accès à KONTA reste bloqué jusqu’à sa confirmation. Réessayez.");
  await expect(other.getByRole("button", { name: "Se connecter" })).toBeDisabled();
  await expect(other.getByRole("button", { name: "Réessayer la déconnexion" })).toBeVisible();
  const marker = await other.evaluate(() => sessionStorage.getItem("konta-pending-logout"));
  expect(marker).toMatch(/^[1-9][0-9]*$/);
  await other.reload();
  await expect(other.getByRole("alert")).toContainText("Déconnexion non confirmée.");
  await expect(other.getByRole("button", { name: "Se connecter" })).toBeDisabled();
  await expect(other.getByRole("button", { name: "Réessayer la déconnexion" })).toBeVisible();
  await other.unroute("**/api/logout");
  await other.getByRole("button", { name: "Réessayer la déconnexion" }).click();
  await expect(other.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  await expect.poll(() => other.evaluate(() => sessionStorage.getItem("konta-pending-logout"))).toBeNull();

  await other.getByLabel("Adresse e-mail").fill(emails[1]);
  await other.getByLabel("Mot de passe", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Se connecter" }).click();
  await expect(other).toHaveURL(/\/$/);
  const setItem = await other.evaluateHandle(() => Storage.prototype.setItem);
  try {
    await other.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (this === sessionStorage && key === "konta-pending-logout")
          throw new DOMException("Session storage unavailable", "SecurityError");
        return original.call(this, key, value);
      };
    });
    await other.route("**/api/logout", (route) => route.abort("failed"));
    await other.getByRole("button", { name: "Déconnexion", exact: true }).first().click();
    await expect(other.getByRole("alert")).toContainText("Déconnexion non confirmée.");
    await expect(other.getByRole("alert")).toContainText("Impossible de sécuriser la déconnexion dans ce navigateur. Évitez de recharger la page et réessayez.");
    await expect(other.getByRole("button", { name: "Se connecter" })).toBeDisabled();
    await expect(other.getByRole("button", { name: "Réessayer la déconnexion" })).toBeEnabled();
  } finally {
    await other.evaluate((original) => { Storage.prototype.setItem = original; }, setItem);
    await setItem.dispose();
    await other.unroute("**/api/logout");
  }
  await other.getByRole("button", { name: "Réessayer la déconnexion" }).click();
  await expect(other.getByRole("button", { name: "Se connecter" })).toBeEnabled();
});
