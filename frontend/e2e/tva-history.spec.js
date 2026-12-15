import { test, expect } from "@playwright/test";

// All API requests are intercepted; these browser scenarios never write database records.
const api = process.env.API_URL;
const month = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Casablanca",
  year: "numeric",
  month: "2-digit",
}).format(new Date());
const lastDay = new Date(
  Number(month.slice(0, 4)),
  Number(month.slice(5)),
  0,
).getDate();
const snapshot = {
  id: "1",
  utilisateurId: "8",
  periodeDebut: "2025-11-15",
  periodeFin: "2026-02-28",
  tvaCollecteeCentimes: -500,
  tvaDeductibleCentimes: 200,
  montantNetCentimes: -700,
  dateGeneration: "2026-03-01T12:00:00Z",
};
const accounts = [
  {
    id: "1",
    numeroCompte: "4455",
    libelleCompte: "TVA facturée",
    typeCompte: "Passif",
  },
  {
    id: "2",
    numeroCompte: "3455",
    libelleCompte: "TVA récupérable",
    typeCompte: "Actif",
  },
  {
    id: "3",
    numeroCompte: "5141",
    libelleCompte: "Banque",
    typeCompte: "Trésorerie",
  },
];
const register = {
  utilisateurId: "8",
  comptes: accounts,
  journaux: [
    {
      id: "4",
      codeJournal: "OD",
      libelleJournal: "Opérations diverses",
      typeJournal: "Divers",
    },
  ],
  ecritures: [],
};
const entry = (id, account, amount) => ({
  id,
  utilisateurId: "8",
  journalId: "4",
  dateEcriture: `${month}-01`,
  datePiece: `${month}-01`,
  referencePiece: `FIXTURE-${id}`,
  libelleEcriture: "Mouvement TVA signé",
  numeroEcriture: Number(id),
  validatedAt: `${month}-01T12:00:00Z`,
  createdAt: null,
  updatedAt: null,
  contrepassationDeId: null,
  revision: "a".repeat(64),
  lignes: [
    {
      id: `${id}1`,
      compteId: account,
      debitCentimes: amount,
      creditCentimes: 0,
      ordre: 1,
    },
    {
      id: `${id}2`,
      compteId: "3",
      debitCentimes: 0,
      creditCentimes: amount,
      ordre: 2,
    },
  ],
});
const signedRegister = {
  ...register,
  ecritures: [entry("10", "1", 500), entry("11", "2", 200)],
};
const generated = {
  ...snapshot,
  periodeDebut: `${month}-01`,
  periodeFin: `${month}-${lastDay}`,
};
const generateButton = (page) =>
  page.getByRole("button", { name: "Enregistrer le récapitulatif", exact: true });
async function confirm(page) {
  await generateButton(page).click();
  await page.getByRole("button", { name: "Confirmer et enregistrer" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route(`${api}/api/user`, (route) =>
    route.fulfill({
      json: {
        id: "8",
        nom: "History fixture",
        email: "history@example.invalid",
        nomEntreprise: "Société fixture",
      },
    }),
  );
  await page.route(`${api}/api/registre`, (route) =>
    route.fulfill({
      json: {
        ...register,
      },
    }),
  );
  await page.route(`${api}/api/declarations-tva`, (route) =>
    route.fulfill({ json: [] }),
  );
});

test("TVA history displays the exact stored period and signed amounts", async ({
  page,
}) => {
  await page.route(`${api}/api/declarations-tva`, async (route) => {
    expect(route.request().headers()["x-konta-expected-user"]).toBe("8");
    await route.fulfill({ json: [snapshot] });
  });
  await page.goto("/tva");
  await expect(
    page.getByText("15/11/2025 – 28/02/2026", { exact: false }),
  ).toBeVisible();
  await expect(page.locator(".tva-history-table tbody tr .tva-history-amount")).toHaveText("-7,00");
  await expect(generateButton(page)).toBeEnabled();
  await page.getByRole("button", { name: "Consulter le récapitulatif du 15/11/2025 au 28/02/2026 · ID 1", exact: true }).click();
  const detail = page.getByRole("dialog");
  await expect(detail).toContainText("Du 15/11/2025 au 28/02/2026");
  await expect(detail).toContainText("Société fixture");
  await expect(detail).toContainText("MAD");
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = true;
    };
  });
  await detail.getByRole("button", { name: "Imprimer", exact: true }).click();
  expect(await page.evaluate(() => window.__printed)).toBe(true);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".tva-print-document")).toBeVisible();
  await expect(page.locator(".tva-print-document")).toContainText(
    "15/11/2025 au 28/02/2026",
  );
  await expect(page.locator("#root")).toBeHidden();
});

test("signed preview, exact confirmation, submission lock and repeat snapshots", async ({
  page,
}) => {
  await page.route(`${api}/api/registre`, (route) =>
    route.fulfill({ json: signedRegister }),
  );
  let posts = 0;
  let release;
  await page.route(`${api}/api/declarations-tva`, async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: posts ? [generated] : [] });
    posts++;
    expect(route.request().postDataJSON()).toEqual({
      periodeDebut: generated.periodeDebut,
      periodeFin: generated.periodeFin,
      tvaFactureeAttendueCentimes: -500,
      tvaRecuperableAttendueCentimes: 200,
    });
    await new Promise((resolve) => {
      release = resolve;
    });
    await route.fulfill({ status: 201, json: generated });
  });
  await page.goto("/tva");
  await generateButton(page).click();
  await expect(page.getByRole("dialog")).toContainText("-7,00 DH");
  await page
    .getByRole("button", { name: "Confirmer et enregistrer" })
    .evaluate((el) => {
      el.click();
      el.click();
    });
  await expect.poll(() => posts).toBe(1);
  await expect(
    page.getByRole("button", { name: "Enregistrement en cours…" }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("status").filter({ hasText: "Récapitulatif TVA enregistré." }),
  ).toBeVisible();
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(1);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fermer" })
    .click();
  await expect(generateButton(page)).toBeEnabled();
  await generateButton(page).click();
  await expect(
    page.getByRole("button", { name: "Confirmer et enregistrer" }),
  ).toBeVisible();
  expect(posts).toBe(1);
});

test("period changes invalidate the reviewed confirmation", async ({
  page,
}) => {
  await page.goto("/tva");
  await generateButton(page).click();
  await page
    .getByRole("combobox", { name: "Période", exact: true })
    .evaluate((el) => {
      el.value = [...el.options].find(
        (option) => option.value !== el.value,
      ).value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("changed server preview refreshes the register and requires new confirmation", async ({
  page,
}) => {
  let changed = false,
    posts = 0;
  await page.route(`${api}/api/registre`, (route) =>
    route.fulfill({ json: changed ? signedRegister : register }),
  );
  await page.route(`${api}/api/declarations-tva`, (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    posts++;
    changed = true;
    return route.fulfill({
      status: 409,
      json: { code: "TVA_PREVIEW_CHANGED" },
    });
  });
  await page.goto("/tva");
  await confirm(page);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Le calcul de TVA a changé" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Aperçu du calcul TVA" }),
  ).toContainText("-7,00 DH");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(posts).toBe(1);
  await generateButton(page).click();
  await expect(page.getByRole("dialog")).toContainText("-7,00 DH");
});

for (const outcome of ["network", "server", "timeout", "invalid"]) {
  test(`uncertain ${outcome} outcome is not replayed, including after navigation`, async ({
    page,
  }) => {
    let posts = 0;
    await page.route(`${api}/api/declarations-tva`, (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: [] });
      posts++;
      if (outcome === "network") return route.abort("connectionfailed");
      if (outcome === "timeout") return route.abort("timedout");
      return route.fulfill({
        status: outcome === "server" ? 500 : 201,
        json: outcome === "invalid" ? { ...generated, utilisateurId: "9" } : {},
      });
    });
    await page.goto("/tva");
    await confirm(page);
    await expect(
      page.getByText("Enregistrement non confirmé.", { exact: false }),
    ).toBeVisible();
    await expect(generateButton(page)).toBeDisabled();
    await page
      .getByRole("link", { name: "Paramètres", exact: true })
      .first()
      .click();
    await page.getByRole("link", { name: "TVA", exact: true }).first().click();
    await expect(
      page.getByText("Enregistrement non confirmé.", { exact: false }),
    ).toBeVisible();
    await expect(generateButton(page)).toBeDisabled();
    await page.reload();
    await expect(
      page.getByText("Un enregistrement précédent doit être vérifié.", { exact: false }),
    ).toBeVisible();
    await expect(generateButton(page)).toBeDisabled();
    await page
      .getByRole("button", { name: "Actualiser les données et l’historique", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "J’ai vérifié l’historique",
        exact: false,
      }),
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "J’ai vérifié l’historique", exact: false })
      .click();
    await expect(generateButton(page)).toBeEnabled();
    expect(posts).toBe(1);
  });
}

test("saved snapshot success remains distinct from a failed history refresh", async ({
  page,
}) => {
  let saved = false;
  await page.route(`${api}/api/declarations-tva`, (route) => {
    if (route.request().method() === "POST") {
      saved = true;
      return route.fulfill({
        status: 201,
        json: {
          ...generated,
          tvaCollecteeCentimes: 0,
          tvaDeductibleCentimes: 0,
          montantNetCentimes: 0,
        },
      });
    }
    return saved
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: [snapshot] });
  });
  await page.goto("/tva");
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(1);
  await confirm(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fermer" })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Récapitulatif enregistré. L’historique" }),
  ).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "L’historique affiché n’est pas à jour" }),
  ).toBeVisible();
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(1);
});

test("a late pre-save history response cannot replace the refreshed snapshot", async ({ page }) => {
  const saved = {
    ...generated,
    tvaCollecteeCentimes: 0,
    tvaDeductibleCentimes: 0,
    montantNetCentimes: 0,
  };
  let releaseOldHistory;
  let firstRequest;
  let reads = 0;
  const oldHistory = new Promise((resolve) => { releaseOldHistory = resolve; });
  await page.route(`${api}/api/declarations-tva`, async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({
        periodeDebut: saved.periodeDebut,
        periodeFin: saved.periodeFin,
        tvaFactureeAttendueCentimes: 0,
        tvaRecuperableAttendueCentimes: 0,
      });
      return route.fulfill({ status: 201, json: saved });
    }
    if (++reads === 1) {
      firstRequest = route.request();
      await oldHistory;
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: [saved] });
  });

  await page.goto("/tva");
  await expect(page.getByText("Chargement de l’historique…")).toBeVisible();
  await confirm(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).click();
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(1);
  const lateResponse = page.waitForResponse((response) => response.request() === firstRequest);
  releaseOldHistory();
  await lateResponse;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(1);
  await expect(page.locator(".tva-history-table tbody tr")).toContainText("Réf.");
});

for (const source of [
  "loading",
  "unavailable",
  "invalid",
  "missing-roots",
  "limit",
  "empty",
]) {
  test(`${source} accounting data cannot be mistaken for a verified zero preview`, async ({
    page,
  }) => {
    await page.route(`${api}/api/registre`, async (route) => {
      if (source === "loading") return; // Intentionally unresolved until the page closes.
      if (source === "unavailable")
        return route.fulfill({ status: 503, json: {} });
      const data =
        source === "empty"
          ? { ...register, comptes: [], journaux: [] }
          : source === "missing-roots"
            ? { ...register, comptes: accounts.slice(1) }
            : source === "limit"
              ? {
                  ...register,
                  ecritures: [
                    entry("10", "1", Number.MAX_SAFE_INTEGER),
                    entry("11", "2", 1),
                  ],
                }
              : {
                  ...signedRegister,
                  comptes: accounts.map((a) =>
                    a.id === "1" ? { ...a, typeCompte: "Actif" } : a,
                  ),
                };
      return route.fulfill({ json: data });
    });
    await page.goto("/tva");
    await expect(generateButton(page)).toBeDisabled();
    const preview = page.getByRole("region", {
      name: "Aperçu du calcul TVA",
    });
    await expect(preview.getByRole("alert")).toBeVisible();
    await expect(
      preview.getByText("TVA calculée : 0,00 DH", { exact: false }),
    ).toHaveCount(0);
    if (source === "limit")
      await expect(preview).toContainText("Limite monétaire");
    if (source === "unavailable")
      await expect(preview).toContainText("indisponibles");
  });
}

test("fresh zero movements and a failed history refresh have distinct states", async ({
  page,
}) => {
  let fail = false;
  await page.route(`${api}/api/declarations-tva`, (route) =>
    fail
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: [] }),
  );
  await page.goto("/tva");
  await expect(
    page.getByText("Aucune écriture validée pour cette période.", { exact: false }),
  ).toBeVisible();
  await expect(generateButton(page)).toBeEnabled();
  await expect(page.getByText("Aucun récapitulatif enregistré.")).toBeVisible();
  fail = true;
  await page.getByRole("button", { name: "Actualiser l’historique" }).click();
  await expect(
    page.getByText("L’historique affiché n’est pas à jour", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Aucun récapitulatif enregistré.")).toHaveCount(0);
});

test("a session conflict is never treated as a changed TVA preview", async ({
  page,
}) => {
  let posts = 0,
    reads = 0;
  await page.route(`${api}/api/registre`, (route) => {
    reads++;
    return route.fulfill({ json: register });
  });
  await page.route(`${api}/api/declarations-tva`, (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    posts++;
    return route.fulfill({ status: 409, json: { code: "SESSION_CHANGED" } });
  });
  await page.goto("/tva");
  await expect(generateButton(page)).toBeEnabled();
  const initialReads = reads;
  await confirm(page);
  await expect(
    page.getByText("Le calcul de TVA a changé", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(posts).toBe(1);
  expect(reads).toBe(initialReads);
});

test("TVA history refuses a response belonging to another workspace", async ({
  page,
}) => {
  await page.route(`${api}/api/declarations-tva`, (route) =>
    route.fulfill({ json: [{ ...snapshot, utilisateurId: "9" }] }),
  );
  await page.goto("/tva");
  await expect(page.getByRole("alert")).toContainText(
    "Impossible de vérifier votre historique TVA.",
  );
  await expect(page.locator(".tva-history-table tbody tr")).toHaveCount(0);
  await expect(page.getByText("Aucun récapitulatif enregistré.")).toHaveCount(0);
});
