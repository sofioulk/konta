import { beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import { apiAccountingService as accounting, apiAuthService as auth } from "./apiService";
import { advanceSessionGeneration, http } from "./httpClient";
import { ServiceError, traduireErreur } from "../errors";

const owner = "9007199254740993";
const user = { id: owner, nom: "Karim", email: "karim@example.ma", nomEntreprise: null };
const account = { id: "11", numeroCompte: "3421", libelleCompte: "Clients", typeCompte: "Actif" };
const journal = { id: "12", codeJournal: "VE", libelleJournal: "Ventes", typeJournal: "Ventes" };
const entry = {
  id: "13", utilisateurId: owner, journalId: "12", dateEcriture: "2026-12-05",
  libelleEcriture: "Vente", referencePiece: null, datePiece: null,
  numeroEcriture: null, validatedAt: null, createdAt: null, updatedAt: null,
  contrepassationDeId: null, revision: "a".repeat(64),
  lignes: [
    { id: "14", compteId: "11", debitCentimes: 10025, creditCentimes: 0, ordre: 1 },
    { id: "15", compteId: "16", debitCentimes: 0, creditCentimes: 10025, ordre: 2 },
  ],
};
const secondAccount = { ...account, id: "16", numeroCompte: "7111", typeCompte: "Produits" };
const snapshot = {
  id: "17", utilisateurId: owner, periodeDebut: "2026-12-01", periodeFin: "2026-12-31",
  tvaCollecteeCentimes: -500, tvaDeductibleCentimes: -200,
  montantNetCentimes: -300, dateGeneration: "2026-12-31T10:00:00+00:00",
};
beforeEach(() => vi.restoreAllMocks());

describe("services Laravel", () => {
  it.each(["connexion", "inscription"])("annule %s si la session change pendant le CSRF", async (operation) => {
    let release;
    vi.spyOn(http, "get").mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: user });
    const pending = operation === "connexion"
      ? auth.connexion(user.email, "secret")
      : auth.inscription("Karim", user.email, "secret", "secret");
    advanceSessionGeneration();
    release({ data: null });
    await expect(pending).rejects.toMatchObject({ statut: 409 });
    expect(post).not.toHaveBeenCalled();
  });

  it("refuse de déconnecter un autre compte pendant la reprise d'un logout", async () => {
    const get = vi.spyOn(http, "get");
    get.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { ...user, id: "7" } });
    const post = vi.spyOn(http, "post");
    await expect(auth.deconnexion(owner, { verifierSession: true }))
      .rejects.toMatchObject({ statut: 409, donnees: { code: "SESSION_CHANGED" } });
    expect(post).not.toHaveBeenCalled();
  });

  it("confirme une déconnexion déjà effective sans refaire de mutation", async () => {
    vi.spyOn(http, "get").mockResolvedValueOnce({ data: null })
      .mockRejectedValueOnce(new ServiceError("Session expirée", 401));
    const post = vi.spyOn(http, "post");
    await expect(auth.deconnexion(owner, { verifierSession: true })).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  it("garde les cookies et le jeton CSRF, puis utilise le profil retourné sans GET supplémentaire", async () => {
    expect(http.defaults.withCredentials).toBe(true);
    expect(http.defaults.withXSRFToken).toBe(true);
    const get = vi.spyOn(http, "get").mockResolvedValue({ data: null });
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: user });
    expect(await auth.connexion(user.email, "secret")).toEqual(user);
    expect(await auth.inscription("Karim", user.email, "secret", "confirmation indépendante")).toEqual(user);
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      "/sanctum/csrf-cookie", "/sanctum/csrf-cookie",
    ]);
    expect(post).toHaveBeenCalledWith("/api/register", {
      name: "Karim", email: user.email, password: "secret",
      password_confirmation: "confirmation indépendante",
    });
    expect(post).toHaveBeenCalledWith("/api/login", {
      email: user.email, password: "secret",
    });
  });

  it("restaure la session et modifie le profil sans envoyer l'email", async () => {
    vi.spyOn(http, "get").mockResolvedValue({ data: user });
    const patch = vi.spyOn(http, "patch").mockResolvedValue({ data: { ...user, nomEntreprise: "KONTA" } });
    expect(await auth.utilisateur()).toEqual(user);
    expect((await auth.modifierProfil("Karim", "KONTA")).nomEntreprise).toBe("KONTA");
    expect(patch).toHaveBeenCalledWith("/api/user", { nom: "Karim", nomEntreprise: "KONTA" });
    patch.mockResolvedValueOnce({ data: user });
    expect((await auth.modifierProfil("Karim", null)).nomEntreprise).toBeNull();
    expect(patch).toHaveBeenLastCalledWith("/api/user", { nom: "Karim", nomEntreprise: null });
  });

  it("envoie uniquement les champs éditables du compte", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: account });
    const put = vi.spyOn(http, "put").mockResolvedValue({ data: account });
    await accounting.enregistrerCompte(account);
    await accounting.enregistrerCompte(account, true);
    const body = { numeroCompte: "3421", libelleCompte: "Clients" };
    expect(post).toHaveBeenCalledWith("/api/comptes", body);
    expect(put).toHaveBeenCalledWith("/api/comptes/11", body);
  });

  it("charge un registre complet et vérifie les relations et le propriétaire", async () => {
    const get = vi.spyOn(http, "get").mockResolvedValue({
      data: { utilisateurId: owner, comptes: [account, secondAccount], journaux: [journal], ecritures: [entry] },
    });
    expect(await accounting.chargerRegistre(owner)).toEqual({
      comptes: [account, secondAccount], journaux: [journal], ecritures: [entry],
    });
    expect(get).toHaveBeenCalledWith("/api/registre");
    get.mockResolvedValueOnce({ data: { utilisateurId: owner, comptes: [account], journaux: [journal], ecritures: [entry] } });
    await expect(accounting.chargerRegistre(owner)).rejects.toMatchObject({ statut: 502 });
    get.mockResolvedValueOnce({ data: { utilisateurId: owner, comptes: [account, secondAccount], journaux: [journal], ecritures: [entry] } });
    await expect(accounting.chargerRegistre("2")).rejects.toMatchObject({ statut: 502 });
    get.mockResolvedValueOnce({ data: { comptes: [], journaux: [] } });
    await expect(accounting.chargerRegistre(owner)).rejects.toMatchObject({ statut: 502 });
  });

  it("envoie le brouillon exact, la révision If-Match et la contrepassation metadata seule", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: entry });
    const put = vi.spyOn(http, "put").mockResolvedValue({ data: entry });
    const del = vi.spyOn(http, "delete").mockResolvedValue({ status: 204 });
    const draft = { ...entry, id: "13", lignes: entry.lignes.map((line) => ({ ...line, ordre: 99 })) };
    await accounting.creerEcriture(draft);
    expect(post).toHaveBeenCalledWith("/api/ecritures", {
      journalId: "12", dateEcriture: "2026-12-05", libelleEcriture: "Vente",
      referencePiece: null, datePiece: null,
      lignes: [
        { compteId: "11", debitCentimes: 10025, creditCentimes: 0 },
        { compteId: "16", debitCentimes: 0, creditCentimes: 10025 },
      ],
    });
    await accounting.modifierEcriture(draft);
    expect(put.mock.calls[0][2]).toEqual({ headers: { "If-Match": '"' + entry.revision + '"' } });
    await accounting.supprimerEcriture(entry.id, entry.revision);
    expect(del).toHaveBeenCalledWith("/api/ecritures/13", { headers: { "If-Match": '"' + entry.revision + '"' } });
    await accounting.validerEcriture(entry.id, entry.revision);
    expect(post).toHaveBeenCalledWith("/api/ecritures/13/valider", undefined, {
      headers: { "If-Match": '"' + entry.revision + '"' },
    });
    await accounting.contrepasserEcriture(entry.id, { dateEcriture: entry.dateEcriture, libelleEcriture: "Correction" });
    expect(post).toHaveBeenCalledWith("/api/ecritures/13/contrepasser", {
      dateEcriture: entry.dateEcriture, libelleEcriture: "Correction",
    });
    await accounting.modifierEcriture({ ...draft, contrepassationDeId: "10" });
    expect(put.mock.calls[1][1]).toEqual({
      journalId: "12", dateEcriture: entry.dateEcriture, libelleEcriture: entry.libelleEcriture,
      referencePiece: null, datePiece: null,
    });
  });

  it("propage le refus d'une mutation comptable", async () => {
    const failure = new ServiceError("Écriture refusée", 422);
    vi.spyOn(http, "post").mockRejectedValueOnce(failure);
    await expect(accounting.creerEcriture(entry)).rejects.toBe(failure);
  });

  it("conserve les montants TVA signés et les données du conflit de prévisualisation", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: snapshot });
    expect(await accounting.creerRecapitulatifTva({
      periodeDebut: snapshot.periodeDebut, periodeFin: snapshot.periodeFin,
      tvaFactureeAttendueCentimes: -500, tvaRecuperableAttendueCentimes: -200,
    }, owner)).toEqual(snapshot);
    expect(post.mock.calls[0][1]).toEqual({
      periodeDebut: "2026-12-01", periodeFin: "2026-12-31",
      tvaFactureeAttendueCentimes: -500, tvaRecuperableAttendueCentimes: -200,
    });
    const error = new AxiosError("Conflict");
    error.response = { status: 409, data: { code: "TVA_PREVIEW_CHANGED",
      tvaCollecteeCentimes: -450, tvaDeductibleCentimes: -200, montantNetCentimes: -250 } };
    expect(traduireErreur(error).donnees).toMatchObject({
      code: "TVA_PREVIEW_CHANGED", montantNetCentimes: -250,
    });
  });

  it.each([
    { utilisateurId: "99" }, { periodeDebut: "2026-11-01" },
    { periodeFin: "2027-01-31" },
    { tvaCollecteeCentimes: -400, montantNetCentimes: -200 },
    { tvaDeductibleCentimes: -100, montantNetCentimes: -400 },
    { montantNetCentimes: 300 },
  ])("refuse un instantané qui ne correspond pas à la confirmation : %j", async (changes) => {
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { ...snapshot, ...changes } });
    await expect(accounting.creerRecapitulatifTva({
      periodeDebut: snapshot.periodeDebut, periodeFin: snapshot.periodeFin,
      tvaFactureeAttendueCentimes: -500, tvaRecuperableAttendueCentimes: -200,
    }, owner)).rejects.toMatchObject({ statut: 502 });
    expect(post).toHaveBeenCalledTimes(1);
  });
});
