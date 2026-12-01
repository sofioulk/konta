import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiAccountingService as accounting,
  apiAuthService as auth,
} from "./apiService";
import { http } from "./httpClient";
import { ServiceError, traduireErreur } from "../errors";
import { AxiosError } from "axios";
import { comptesDemo, ecrituresDemo, utilisateurDemo } from "../mock/demoData";
const periode = { debut: "2026-11-01", fin: "2026-11-30" };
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
      return { data: null };
    });
    const post = vi.spyOn(http, "post").mockImplementation(async (url) => {
      calls.push(url);
      return { data: { data: utilisateurDemo } };
    });
    expect(await auth.connexion("test@example.ma", "password")).toEqual(
      utilisateurDemo,
    );
    expect(calls).toEqual(["/sanctum/csrf-cookie", "/api/login"]);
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
    expect(post).toHaveBeenCalledWith("/api/comptes", comptesDemo[0]);
    expect(put).toHaveBeenCalledWith(
      "/api/comptes/" + comptesDemo[0].id,
      comptesDemo[0],
    );
  });
  it("transmet les montants entiers sans conversion DH", async () => {
    const post = vi
      .spyOn(http, "post")
      .mockResolvedValue({ data: { data: ecrituresDemo[0] } });
    expect(await accounting.creerEcriture(ecrituresDemo[0])).toEqual(
      ecrituresDemo[0],
    );
    expect(post).toHaveBeenCalledWith("/api/ecritures", ecrituresDemo[0]);
    expect(ecrituresDemo[0].lignes[0].debitCentimes).toBe(120000);
  });
  it("adresse tous les rapports avec les bornes demandées", async () => {
    const get = vi.spyOn(http, "get").mockResolvedValue({ data: { data: [] } });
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
