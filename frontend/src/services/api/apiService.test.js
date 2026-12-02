import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiAccountingService as accounting,
  apiAuthService as auth,
} from "./apiService";
import { http } from "./httpClient";
import { ServiceError, traduireErreur } from "../errors";
import { AxiosError } from "axios";
import {
  comptesDemo,
  ecrituresDemo,
  journauxDemo,
  utilisateurDemo,
} from "../mock/demoData";
import { chargerCollection, lirePageCollection } from "./collections";
import { calculerGrandLivre } from "@/domain/ledger";
import { calculerBalance } from "@/domain/balance";
import { calculerTva } from "@/domain/tva";
const periode = { debut: "2026-11-01", fin: "2026-11-30" };
const grandLivre = calculerGrandLivre(comptesDemo[0], ecrituresDemo, periode);
const balance = calculerBalance(comptesDemo, ecrituresDemo, periode);
const resumeTva = calculerTva(comptesDemo, ecrituresDemo, periode);
beforeEach(() => vi.restoreAllMocks());
describe("contrat REST Laravel", () => {
  it("envoie les cookies Sanctum et le jeton XSRF", () => {
    expect(http.defaults.withCredentials).toBe(true);
    expect(http.defaults.withXSRFToken).toBe(true);
  });
  it("initialise CSRF avant de se connecter", async () => {
    const calls = [];
    vi.spyOn(http, "get").mockImplementation(async (url) => {
      calls.push(url);
      return { data: url === "/api/user" ? utilisateurDemo : null };
    });
    const post = vi.spyOn(http, "post").mockImplementation(async (url) => {
      calls.push(url);
      return { data: { data: utilisateurDemo } };
    });
    expect(await auth.connexion("test@example.ma", "password")).toEqual(
      utilisateurDemo,
    );
    expect(calls).toEqual(["/sanctum/csrf-cookie", "/api/login", "/api/user"]);
    expect(post).toHaveBeenCalledWith("/api/login", {
      email: "test@example.ma",
      password: "password",
    });
  });
  it("seule une réponse 401 signifie une session absente", async () => {
    const get = vi
      .spyOn(http, "get")
      .mockRejectedValue(new ServiceError("Session expirée.", 401));
    expect(await auth.utilisateur()).toBeNull();
    get.mockRejectedValue(new ServiceError("Indisponible", 503));
    await expect(auth.utilisateur()).rejects.toMatchObject({ statut: 503 });
  });
  it("distingue la création et la modification des comptes", async () => {
    const post = vi
      .spyOn(http, "post")
      .mockResolvedValue({ data: comptesDemo[0] });
    const put = vi
      .spyOn(http, "put")
      .mockResolvedValue({ data: { data: comptesDemo[0] } });
    expect(await accounting.enregistrerCompte(comptesDemo[0], false)).toEqual(
      comptesDemo[0],
    );
    expect(await accounting.enregistrerCompte(comptesDemo[0], true)).toEqual(
      comptesDemo[0],
    );
    const request = {
      numeroCompte: comptesDemo[0].numeroCompte,
      libelleCompte: comptesDemo[0].libelleCompte,
      typeCompte: comptesDemo[0].typeCompte,
    };
    expect(post).toHaveBeenCalledWith("/api/comptes", request);
    expect(put).toHaveBeenCalledWith(
      "/api/comptes/" + comptesDemo[0].id,
      request,
    );
  });
  it("transmet les montants entiers sans conversion DH", async () => {
    const post = vi
      .spyOn(http, "post")
      .mockResolvedValue({ data: { data: ecrituresDemo[0] } });
    const draft = structuredClone(ecrituresDemo[0]);
    draft.lignes.forEach((line) => (line.ordre = 99));
    expect(await accounting.creerEcriture(draft)).toEqual(ecrituresDemo[0]);
    expect(post).toHaveBeenCalledWith("/api/ecritures", {
      dateEcriture: ecrituresDemo[0].dateEcriture,
      reference: ecrituresDemo[0].reference,
      libelleEcriture: ecrituresDemo[0].libelleEcriture,
      journalId: ecrituresDemo[0].journalId,
      lignes: ecrituresDemo[0].lignes.map((line, index) => ({
        compteId: line.compteId,
        debitCentimes: line.debitCentimes,
        creditCentimes: line.creditCentimes,
        ordre: index + 1,
      })),
    });
    expect(ecrituresDemo[0].lignes[0].debitCentimes).toBe(120000);
  });
  it("adresse tous les rapports avec les bornes demandées", async () => {
    const responses = {
      "/api/rapports/journal": [],
      "/api/rapports/grand-livre": grandLivre,
      "/api/rapports/balance": balance,
      "/api/tva/resume": resumeTva,
    };
    const get = vi.spyOn(http, "get").mockImplementation(async (url) => ({
      data: { data: responses[url] },
    }));
    await accounting.rapportJournal(periode);
    await accounting.rapportGrandLivre("3421", periode);
    await accounting.rapportBalance(periode);
    await accounting.resumeTva(periode);
    expect(get.mock.calls).toEqual([
      ["/api/rapports/journal", { params: periode }],
      [
        "/api/rapports/grand-livre",
        { params: { ...periode, compteId: "3421" } },
      ],
      ["/api/rapports/balance", { params: periode }],
      ["/api/tva/resume", { params: periode }],
    ]);
  });
  it.each([401, 403, 404, 409, 422])(
    "traduit HTTP %i et conserve les erreurs de champs",
    (status) => {
      const error = new AxiosError("English server message");
      error.response = {
        status,
        data: { errors: { reference: ["Référence déjà utilisée."] } },
        statusText: "Error",
        headers: {},
        config: { headers: http.defaults.headers },
      };
      const translated = traduireErreur(error);
      expect(translated.statut).toBe(status);
      expect(translated.message).not.toContain("English");
      expect(translated.champs?.reference).toEqual([
        "Référence déjà utilisée.",
      ]);
    },
  );
  it("ne transforme pas un échec d’enregistrement en succès", async () => {
    vi.spyOn(http, "post").mockRejectedValue(new ServiceError("Conflit", 409));
    await expect(
      accounting.creerEcriture(ecrituresDemo[0]),
    ).rejects.toMatchObject({ statut: 409 });
  });
});
it.each(["connexion", "inscription"])(
  "récupère le profil après %s Sanctum HTTP 204",
  async (action) => {
    const get = vi
      .spyOn(http, "get")
      .mockResolvedValue({ data: { data: utilisateurDemo } });
    vi.spyOn(http, "post").mockResolvedValue({ status: 204, data: "" });
    const user =
      action === "connexion"
        ? await auth.connexion("test@example.ma", "password")
        : await auth.inscription("Test", "test@example.ma", "password");
    expect(user).toEqual(utilisateurDemo);
    expect(get.mock.calls.map((c) => c[0])).toEqual([
      "/sanctum/csrf-cookie",
      "/api/user",
    ]);
  },
);

describe("DTO Laravel vers modèle frontend", () => {
  const laravelUser = {
    id: 7,
    name: "Karim Benali",
    email: "karim@example.ma",
    email_verified_at: null,
  };
  const expectedUser = {
    id: "7",
    nom: "Karim Benali",
    email: "karim@example.ma",
  };
  const laravelAccount = {
    id: 12,
    numero_compte: "3421",
    libelle_compte: "Clients",
    type_compte: "Actif",
  };
  const laravelJournal = {
    id: 4,
    code_journal: "VE",
    libelle_journal: "Ventes",
    type_journal: "Ventes",
  };
  const laravelEntry = {
    id: 41,
    date_ecriture: "2026-11-05",
    reference: "VE-2026-001",
    libelle_ecriture: "Vente",
    journal_id: 4,
    user_id: 7,
    lignes: [
      {
        id: 91,
        compte_id: 12,
        debit_centimes: 120000,
        credit_centimes: 0,
        ordre: 1,
      },
    ],
  };

  it("accepte /api/user Eloquent et les réponses de connexion/profil", async () => {
    const get = vi.spyOn(http, "get").mockImplementation(async (url) => ({
      data: url === "/api/user" ? laravelUser : null,
    }));
    vi.spyOn(http, "post").mockResolvedValue({ status: 204, data: "" });
    vi.spyOn(http, "patch").mockResolvedValue({
      data: { data: laravelUser },
    });
    expect(await auth.utilisateur()).toEqual(expectedUser);
    expect(await auth.connexion("karim@example.ma", "password")).toEqual(
      expectedUser,
    );
    expect(
      await auth.modifierProfil("Karim Benali", "karim@example.ma"),
    ).toEqual(expectedUser);
    expect(get.mock.calls.map(([url]) => url)).toEqual([
      "/api/user",
      "/sanctum/csrf-cookie",
      "/api/user",
    ]);
  });

  it("aligne les IDs numériques et clés étrangères avec les paramètres d’URL", async () => {
    vi.spyOn(http, "get").mockImplementation(async (url) => ({
      data:
        url === "/api/comptes"
          ? [laravelAccount]
          : url === "/api/journaux"
            ? [laravelJournal]
            : [laravelEntry],
    }));
    const comptes = await accounting.listerComptes();
    const journaux = await accounting.listerJournaux();
    const ecritures = await accounting.listerEcritures();
    expect(comptes[0]).toEqual({
      id: "12",
      numeroCompte: "3421",
      libelleCompte: "Clients",
      typeCompte: "Actif",
    });
    expect(journaux[0].id).toBe("4");
    expect(ecritures[0]).toMatchObject({
      id: "41",
      journalId: "4",
      utilisateurId: "7",
      lignes: [{ id: "91", compteId: "12", debitCentimes: 120000 }],
    });
    expect(ecritures.find((e) => e.id === "41")).toBeDefined();
    expect(
      comptes.find((c) => c.id === ecritures[0].lignes[0].compteId),
    ).toBeDefined();
  });

  it("normalise aussi les objets retournés par lecture et mutation", async () => {
    vi.spyOn(http, "get").mockResolvedValue({ data: { data: laravelEntry } });
    const post = vi
      .spyOn(http, "post")
      .mockResolvedValue({ data: { data: laravelEntry } });
    const put = vi.spyOn(http, "put").mockResolvedValue({ data: laravelEntry });
    expect((await accounting.obtenirEcriture("41")).id).toBe("41");
    expect(
      (await accounting.creerEcriture(ecrituresDemo[0])).lignes[0].compteId,
    ).toBe("12");
    expect(
      (await accounting.modifierEcriture(ecrituresDemo[0])).journalId,
    ).toBe("4");
    expect(post.mock.calls[0][1]).not.toHaveProperty("utilisateurId");
    expect(post.mock.calls[0][1]).not.toHaveProperty("id");
    expect(post.mock.calls[0][1].lignes[0]).not.toHaveProperty("id");
    expect(put.mock.calls[0][0]).toBe("/api/ecritures/e1");
    expect(put.mock.calls[0][1]).not.toHaveProperty("id");
    expect(put.mock.calls[0][1].lignes[0]).not.toHaveProperty("id");
  });

  it("normalise les IDs des instantanés TVA et conserve le net signé", async () => {
    const declaration = {
      id: 8,
      periode_debut: "2026-11-01",
      periode_fin: "2026-11-30",
      tva_collectee_centimes: 10000,
      tva_deductible_centimes: 12000,
      montant_net_centimes: -2000,
      date_generation: "2026-12-01T10:00:00Z",
      user_id: 7,
    };
    vi.spyOn(http, "get").mockResolvedValue({ data: [declaration] });
    const post = vi
      .spyOn(http, "post")
      .mockResolvedValue({ data: { data: declaration } });
    expect((await accounting.listerDeclarationsTva())[0]).toMatchObject({
      id: "8",
      montantNetCentimes: -2000,
      utilisateurId: "7",
    });
    expect(
      (
        await accounting.creerDeclarationTva({
          id: "client-id",
          periodeDebut: "2026-11-01",
          periodeFin: "2026-11-30",
          tvaCollecteeCentimes: 999999,
          montantNetCentimes: 999999,
          utilisateurId: "another-user",
        })
      ).id,
    ).toBe("8");
    expect(post).toHaveBeenCalledWith("/api/declarations-tva", {
      periodeDebut: "2026-11-01",
      periodeFin: "2026-11-30",
    });
  });

  it("rejette les champs manquants ou les montants textuels avant le rendu", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce({ data: { id: 7, email: "karim@example.ma" } });
    await expect(auth.utilisateur()).rejects.toMatchObject({ statut: 502 });
    get.mockResolvedValueOnce({
      data: [{ ...laravelAccount, numero_compte: 3421 }],
    });
    await expect(accounting.listerComptes()).rejects.toMatchObject({
      statut: 502,
    });
    get.mockResolvedValueOnce({
      data: [{ ...laravelAccount, type_compte: "Inconnu" }],
    });
    await expect(accounting.listerComptes()).rejects.toMatchObject({
      statut: 502,
    });
    get.mockResolvedValueOnce({
      data: [
        {
          ...laravelEntry,
          lignes: [{ ...laravelEntry.lignes[0], debit_centimes: "120000" }],
        },
      ],
    });
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
    });
    get.mockResolvedValueOnce({
      data: [
        {
          id: 8,
          periode_debut: "date invalide",
          periode_fin: "2026-11-30",
          tva_collectee_centimes: 10000,
          tva_deductible_centimes: 12000,
          montant_net_centimes: -2000,
          date_generation: "2026-12-01T10:00:00Z",
          user_id: 7,
        },
      ],
    });
    await expect(accounting.listerDeclarationsTva()).rejects.toMatchObject({
      statut: 502,
    });
  });
});

describe("collections paginées", () => {
  const page = (current, last, total, items) => ({
    data: {
      data: items,
      links: {
        next: current < last ? `/api/ecritures?page=${current + 1}` : null,
      },
      meta: {
        current_page: current,
        last_page: last,
        total,
        per_page: 2,
      },
    },
  });

  it("conserve les métadonnées Laravel pour contrôler la complétude", () => {
    expect(
      lirePageCollection(
        page(1, 2, 3, [{ id: "a" }]).data,
        "/api/ecritures",
        1,
      ),
    ).toEqual({
      items: [{ id: "a" }],
      pagination: {
        currentPage: 1,
        lastPage: 2,
        total: 3,
        perPage: 2,
        next: "/api/ecritures?page=2",
      },
    });
  });

  it.each([
    ["listerComptes", "/api/comptes", comptesDemo[0]],
    ["listerJournaux", "/api/journaux", journauxDemo[0]],
    ["listerEcritures", "/api/ecritures", ecrituresDemo[0]],
    [
      "listerDeclarationsTva",
      "/api/declarations-tva",
      {
        id: "t1",
        periodeDebut: "2026-11-01",
        periodeFin: "2026-11-30",
        tvaCollecteeCentimes: 20000,
        tvaDeductibleCentimes: 10000,
        montantNetCentimes: 10000,
        dateGeneration: "2026-11-30T12:00:00.000Z",
        utilisateurId: "u1",
      },
    ],
  ])(
    "charge toutes les pages avant de rendre %s",
    async (method, path, fixture) => {
      const items = ["older", "current", "latest"].map((id) => ({
        ...fixture,
        id,
      }));
      const get = vi
        .spyOn(http, "get")
        .mockImplementation(async (_url, options) =>
          options?.params?.page === 2
            ? page(2, 2, 3, items.slice(2))
            : page(1, 2, 3, items.slice(0, 2)),
        );
      expect(await accounting[method]()).toEqual(items);
      expect(get.mock.calls).toEqual([[path], [path, { params: { page: 2 } }]]);
    },
  );

  it("accepte une liste brute ou une enveloppe explicitement complète", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce({ data: [{ id: "a" }] });
    expect(await chargerCollection("/api/comptes")).toEqual([{ id: "a" }]);
    get.mockResolvedValueOnce({
      data: { data: [{ id: "b" }], meta: { complete: true } },
    });
    expect(await chargerCollection("/api/comptes")).toEqual([{ id: "b" }]);
  });

  it.each([
    [{ data: [{ id: 1 }, { id: "1" }], meta: { complete: true } }],
    [[{ id: "a" }, { id: "a" }]],
    [[{ id: " " }]],
  ])(
    "rejette les identifiants invalides ou dupliqués sans pagination",
    async (body) => {
      vi.spyOn(http, "get").mockResolvedValue({ data: body });
      await expect(chargerCollection("/api/comptes")).rejects.toMatchObject({
        statut: 502,
      });
    },
  );

  it("accepte aussi la pagination native de Laravel à la racine", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce({
      data: {
        current_page: 1,
        last_page: 2,
        total: 3,
        per_page: 2,
        next_page_url: "/api/comptes?page=2",
        data: [{ id: "a" }, { id: "b" }],
      },
    });
    get.mockResolvedValueOnce({
      data: {
        current_page: 2,
        last_page: 2,
        total: 3,
        per_page: 2,
        next_page_url: null,
        data: [{ id: "c" }],
      },
    });
    expect(await chargerCollection("/api/comptes")).toEqual([
      { id: "a" },
      { id: "b" },
      { id: "c" },
    ]);
  });

  it.each([
    [{ data: [{ id: "a" }] }, "métadonnées"],
    [page(2, 2, 1, [{ id: "a" }]).data, "métadonnées"],
    [{ data: null }, "liste data"],
    [
      { data: [{ id: "a" }], meta: { complete: true, current_page: 1 } },
      "paginée",
    ],
  ])("rejette une page ambiguë ou malformée", async (body, message) => {
    vi.spyOn(http, "get").mockResolvedValue({ data: body });
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
      message: expect.stringContaining(message),
    });
  });

  it("rejette un total incomplet au lieu de calculer un rapport partiel", async () => {
    vi.spyOn(http, "get").mockResolvedValue(page(1, 1, 2, [{ id: "a" }]));
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
    });
  });

  it("rejette les doublons ou les totaux changeants entre pages", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce(page(1, 2, 3, [{ id: "a" }, { id: "b" }]));
    get.mockResolvedValueOnce(page(2, 2, 3, [{ id: "a" }]));
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
    });
    get.mockResolvedValueOnce(page(1, 2, 3, [{ id: "a" }, { id: "b" }]));
    get.mockResolvedValueOnce(page(2, 2, 4, [{ id: "c" }, { id: "d" }]));
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
    });
  });

  it("rejette une page intermédiaire vide", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce(page(1, 3, 5, [{ id: "a" }, { id: "b" }]));
    get.mockResolvedValueOnce(page(2, 3, 5, []));
    await expect(accounting.listerEcritures()).rejects.toMatchObject({
      statut: 502,
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("rejette une page intermédiaire courte même si le total est atteint ensuite", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce(page(1, 3, 5, [{ id: "a" }]));
    get.mockResolvedValueOnce(page(2, 3, 5, [{ id: "b" }, { id: "c" }]));
    get.mockResolvedValueOnce(page(3, 3, 5, [{ id: "d" }, { id: "e" }]));
    await expect(chargerCollection("/api/ecritures")).rejects.toMatchObject({
      statut: 502,
    });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("rejette un lien next incohérent avec la page courante", async () => {
    const body = page(1, 2, 3, [{ id: "a" }, { id: "b" }]);
    body.data.links.next = null;
    vi.spyOn(http, "get").mockResolvedValue(body);
    await expect(chargerCollection("/api/ecritures")).rejects.toMatchObject({
      statut: 502,
    });
  });
});
