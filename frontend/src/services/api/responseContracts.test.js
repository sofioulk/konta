import { beforeEach, expect, it, vi } from "vitest";
import { apiAccountingService as accounting, apiAuthService as auth } from "./apiService";
import { http } from "./httpClient";
import { ServiceError } from "../errors";
import { id, normaliserCompte, normaliserRecapitulatifTva, normaliserEcriture, normaliserUtilisateur } from "./normalize";

beforeEach(() => vi.restoreAllMocks());
const base = {
  id: "9007199254740993", utilisateurId: "8", journalId: "2",
  dateEcriture: "2026-12-01", libelleEcriture: "Écriture",
  referencePiece: null, datePiece: null, numeroEcriture: null, validatedAt: null,
  createdAt: null, updatedAt: null, contrepassationDeId: null, revision: "opaque",
  lignes: [
    { id: "4", compteId: "5", debitCentimes: 1, creditCentimes: 0, ordre: 1 },
    { id: "6", compteId: "7", debitCentimes: 0, creditCentimes: 1, ordre: 2 },
  ],
};
it("garde les grands identifiants comme chaînes et les champs nullables", () => {
  expect(normaliserEcriture(base)).toEqual(base);
  expect(() => normaliserEcriture({ ...base, id: Number.MAX_SAFE_INTEGER + 1 })).toThrow();
});
it("dérive la validation des champs réels et conserve la contrepassation", () => {
  const validated = { ...base, numeroEcriture: 1,
    validatedAt: "2026-12-01T12:00:00+00:00", referencePiece: "PIECE",
    datePiece: "2026-12-01", contrepassationDeId: "3" };
  expect(normaliserEcriture(validated)).toEqual(validated);
  expect(() => normaliserEcriture({ ...validated, numeroEcriture: null })).toThrow();
  expect(() => normaliserEcriture({ ...base, revision: undefined })).toThrow();
  expect(() => normaliserEcriture({ ...base, lignes: undefined })).toThrow();
});
it("refuse les réponses anciennes, les IDs numériques et les champs manquants", () => {
  expect(() => normaliserUtilisateur({ id: 1, nom: "A", email: "a@b.ma", nomEntreprise: null })).toThrow();
  expect(() => normaliserUtilisateur({ id: "1", nom: "A", email: "a@b.ma" })).toThrow();
  expect(() => normaliserCompte({ id: "2", numeroCompte: "3421", libelleCompte: "Clients", typeCompte: "Capitaux" })).toThrow();
  expect(() => normaliserEcriture({ ...base, reference: "ancienne", referencePiece: undefined })).toThrow();
});
it("ne transforme pas une erreur réseau ou une réponse incomplète en liste vide", async () => {
  const get = vi.spyOn(http, "get");
  get.mockResolvedValueOnce({ data: { comptes: [], journaux: [] } });
  await expect(accounting.chargerRegistre("8")).rejects.toMatchObject({ statut: 502 });
  get.mockRejectedValueOnce(new Error("Network unavailable"));
  await expect(accounting.chargerRegistre("8")).rejects.toThrow("Network unavailable");
  get.mockRejectedValueOnce(new ServiceError("Session absente", 401));
  await expect(auth.utilisateur()).resolves.toBeNull();
  get.mockRejectedValueOnce(new ServiceError("Service indisponible", 503));
  await expect(auth.utilisateur()).rejects.toMatchObject({ statut: 503 });
});
it("refuse les périodes TVA inversées, les totaux incohérents et les écarts hors limites", () => {
  const snapshot = {
    id: "1", utilisateurId: "8", periodeDebut: "2026-10-01", periodeFin: "2026-12-31",
    tvaCollecteeCentimes: -500, tvaDeductibleCentimes: -200,
    montantNetCentimes: -300, dateGeneration: "2026-12-31T10:00:00+00:00",
  };
  expect(normaliserRecapitulatifTva(snapshot)).toEqual(snapshot);
  expect(() => normaliserRecapitulatifTva({ ...snapshot, periodeFin: "2026-09-30" })).toThrow();
  expect(() => normaliserRecapitulatifTva({ ...snapshot, montantNetCentimes: -299 })).toThrow();
  expect(() => normaliserRecapitulatifTva({ ...snapshot,
    tvaCollecteeCentimes: Number.MAX_SAFE_INTEGER, tvaDeductibleCentimes: -1,
    montantNetCentimes: Number.MAX_SAFE_INTEGER,
  })).toThrow();
});
it("accepte une vraie collection vide et refuse les doublons ou anciens formats", async () => {
  const get = vi.spyOn(http, "get");
  get.mockResolvedValueOnce({ data: { utilisateurId: "8", comptes: [], journaux: [], ecritures: [] } });
  expect(await accounting.chargerRegistre("8")).toEqual({ comptes: [], journaux: [], ecritures: [] });
  get.mockResolvedValueOnce({ data: { utilisateurId: "9", comptes: [], journaux: [], ecritures: [] } });
  await expect(accounting.chargerRegistre("8")).rejects.toMatchObject({ statut: 502 });
  const account = { id: "2", numeroCompte: "3421", libelleCompte: "Clients", typeCompte: "Actif" };
  get.mockResolvedValueOnce({ data: { utilisateurId: "8", comptes: [account, account], journaux: [], ecritures: [] } });
  await expect(accounting.chargerRegistre("8")).rejects.toMatchObject({ statut: 502 });
  get.mockResolvedValueOnce({ data: { data: [account] } });
  await expect(accounting.chargerRegistre("8")).rejects.toMatchObject({ statut: 502 });
});
it("refuse les lignes dupliquées et les références de contrepassation invalides", async () => {
  expect(() => normaliserEcriture({ ...base, lignes: [base.lignes[0], base.lignes[0]] })).toThrow();
  expect(() => normaliserEcriture({ ...base, lignes: [base.lignes[0], { ...base.lignes[1], ordre: 1 }] })).toThrow();
  expect(() => normaliserEcriture({ ...base, contrepassationDeId: base.id })).toThrow();
  vi.spyOn(http, "get").mockResolvedValueOnce({ data: {
    utilisateurId: "8", comptes: [], journaux: [],
    ecritures: [{ ...base, contrepassationDeId: "99" }],
  } });
  await expect(accounting.chargerRegistre("8")).rejects.toMatchObject({ statut: 502 });
});
it("refuse une mutation sans révision avant toute requête HTTP", async () => {
  const put = vi.spyOn(http, "put");
  await expect(accounting.modifierEcriture({ ...base, revision: undefined })).rejects.toMatchObject({ statut: 428 });
  expect(put).not.toHaveBeenCalled();
});

it("refuse les mutations incomplètes avant toute requête HTTP", async () => {
  const post = vi.spyOn(http, "post");
  const put = vi.spyOn(http, "put");
  await expect(accounting.enregistrerCompte({ numeroCompte: "2999" })).rejects.toMatchObject({ statut: 422 });
  for (const line of [null, { compteId: "5", debitCentimes: 1 }, { debitCentimes: 1, creditCentimes: 0 }]) {
    await expect(accounting.creerEcriture({ ...base, lignes: [line, base.lignes[1]] }))
      .rejects.toMatchObject({ statut: 422 });
  }
  await expect(accounting.modifierEcriture({ ...base, contrepassationDeId: "3", journalId: undefined }))
    .rejects.toMatchObject({ statut: 422 });
  expect(post).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("aligne les identifiants sur la plage exacte du backend sans conversion numérique", async () => {
  expect(id("9223372036854775807", "id")).toBe("9223372036854775807");
  for (const value of ["9223372036854775808", "999999999999999999999", "01", "1e0", 1]) {
    expect(() => id(value, "id")).toThrow(ServiceError);
    expect(() => normaliserEcriture({ ...base, lignes: [{ ...base.lignes[0], compteId: value }, base.lignes[1]] }))
      .toThrow(ServiceError);
  }
  const get = vi.spyOn(http, "get").mockResolvedValue({ data: [{ id: "9223372036854775808" }] });
  await expect(accounting.listerRecapitulatifsTva("8")).rejects.toMatchObject({ statut: 502 });
  expect(get).toHaveBeenCalledOnce();
});

it("refuse les heures normalisées implicitement et les réponses imbriquées incomplètes", () => {
  for (const value of ["2026-12-01T24:00:00Z", "2026-12-01T12:60:00Z", "2026-12-01T12:00:60Z",
    "2026-12-01T12:00:00+24:00", "2026-02-30T12:00:00Z", "2026-12-01T12:00:00"]) {
    expect(() => normaliserEcriture({ ...base, updatedAt: value })).toThrow(ServiceError);
  }
  expect(normaliserEcriture({ ...base, updatedAt: "2026-12-01T23:59:59.123456+01:00" }).updatedAt)
    .toBe("2026-12-01T23:59:59.123456+01:00");
  for (const line of [null, [], { ...base.lignes[0], creditCentimes: undefined },
    { ...base.lignes[0], debitCentimes: "1" }, { ...base.lignes[0], ordre: 0 }]) {
    expect(() => normaliserEcriture({ ...base, lignes: [line, base.lignes[1]] })).toThrow(ServiceError);
  }
});

it("isole l’historique TVA sans transformer les périodes ni les montants signés", async () => {
  const snapshot = {
    id: "1", utilisateurId: "8", periodeDebut: "2025-11-15", periodeFin: "2026-02-28",
    tvaCollecteeCentimes: -500, tvaDeductibleCentimes: 200, montantNetCentimes: -700,
    dateGeneration: "2026-03-01T12:00:00Z",
  };
  const get = vi.spyOn(http, "get");
  get.mockResolvedValueOnce({ data: [snapshot] });
  await expect(accounting.listerRecapitulatifsTva("8")).resolves.toEqual([snapshot]);
  get.mockResolvedValueOnce({ data: [snapshot, { ...snapshot, id: "2", utilisateurId: "9" }] });
  await expect(accounting.listerRecapitulatifsTva("8")).rejects.toMatchObject({ statut: 502 });
  get.mockResolvedValueOnce({ data: [] });
  await expect(accounting.listerRecapitulatifsTva("8")).resolves.toEqual([]);
  get.mockRejectedValueOnce(new Error("Network unavailable"));
  await expect(accounting.listerRecapitulatifsTva("8")).rejects.toThrow("Network unavailable");
});
