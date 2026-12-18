import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DataProvider, useData } from "./DataContext";
import { ServiceError } from "@/services/errors";
import { advanceSessionGeneration } from "@/services/api/httpClient";

const mock = vi.hoisted(() => ({
  user: { id: "7" },
  service: {
    chargerRegistre: vi.fn(), enregistrerCompte: vi.fn(), supprimerCompte: vi.fn(),
    creerEcriture: vi.fn(), modifierEcriture: vi.fn(), supprimerEcriture: vi.fn(),
    validerEcriture: vi.fn(), contrepasserEcriture: vi.fn(),
    creerRecapitulatifTva: vi.fn(),
  },
}));
vi.mock("@/services", () => ({ accountingService: mock.service }));
vi.mock("./AuthContext", () => ({ useAuth: () => ({ utilisateur: mock.user }) }));

const register = (id = "a") => ({
  comptes: [{ id }], journaux: [{ id: `j${id}` }], ecritures: [],
});

it("shares the accounting write lock with TVA generation and validates its owner", async () => {
  const storage = new Map();
  const marker = "12345678-1234-4123-8123-123456789abc";
  const randomUUID = vi.spyOn(crypto, "randomUUID").mockReturnValue(marker);
  vi.stubGlobal("sessionStorage", {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  });
  try {
  const data = await loaded();
  const pending = deferred();
  mock.service.creerRecapitulatifTva.mockReturnValueOnce(pending.promise);
  const request = { periodeDebut: "2026-12-01" };
  const creating = data.creerRecapitulatifTva(request);
  await expect(data.creerRecapitulatifTva(request)).rejects.toMatchObject({ statut: 409 });
  await expect(data.creerEcriture({})).rejects.toMatchObject({ statut: 409 });
  expect(mock.service.creerRecapitulatifTva).toHaveBeenCalledExactlyOnceWith(request, "7");
  expect(randomUUID).toHaveBeenCalledTimes(1);
  expect(storage.get("konta-tva-pending:7")).toBe(marker);
  pending.resolve({ id: "saved" });
  await expect(creating).resolves.toEqual({ id: "saved" });
  expect(storage.has("konta-tva-pending:7")).toBe(false);
  } finally { randomUUID.mockRestore(); vi.unstubAllGlobals(); }
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const context = () => {
  let value;
  function Capture() { value = useData(); return null; }
  renderToStaticMarkup(<DataProvider><Capture /></DataProvider>);
  return value;
};
const loaded = async () => {
  const data = context();
  await data.rafraichir();
  return data;
};

beforeEach(() => {
  vi.resetAllMocks();
  mock.user = { id: "7" };
  mock.service.chargerRegistre.mockResolvedValue(register());
});

it("loads the complete register for the canonical owner, without three list requests", async () => {
  await loaded();
  expect(mock.service.chargerRegistre).toHaveBeenCalledExactlyOnceWith("7");
});

it.each([503, 422])("does not treat a failed initial read (HTTP %i) as an empty verified register", async (status) => {
  mock.service.chargerRegistre.mockRejectedValueOnce(new ServiceError("Données indisponibles ou incohérentes", status));
  const data = context();
  await expect(data.rafraichir()).rejects.toMatchObject({ statut: status });
  await expect(data.creerCompte({ numeroCompte: "1" })).rejects.toMatchObject({ statut: 409 });
  expect(mock.service.enregistrerCompte).not.toHaveBeenCalled();
});

it("ignores an obsolete read failure after a newer successful read", async () => {
  const older = deferred();
  mock.service.chargerRegistre.mockReturnValueOnce(older.promise)
    .mockResolvedValueOnce(register("new"));
  const data = context();
  const first = data.rafraichir();
  await data.rafraichir();
  older.reject(new ServiceError("obsolete", 503));
  await expect(first).rejects.toMatchObject({ statut: 503 });
  mock.service.enregistrerCompte.mockResolvedValue({ id: "saved" });
  await expect(data.creerCompte({ numeroCompte: "1" })).resolves.toEqual({ id: "saved" });
});

it("uses explicit account intent and refreshes after each confirmed write", async () => {
  const data = await loaded();
  const account = { id: "4", numeroCompte: "1000" };
  mock.service.enregistrerCompte.mockResolvedValue(account);
  await data.creerCompte(account);
  await data.modifierCompte(account);
  expect(mock.service.enregistrerCompte).toHaveBeenNthCalledWith(1, account, false);
  expect(mock.service.enregistrerCompte).toHaveBeenNthCalledWith(2, account, true);
  expect(mock.service.chargerRegistre).toHaveBeenCalledTimes(3);
});

it("passes the reviewed revision to entry edits, deletion and validation", async () => {
  const data = await loaded();
  const entry = { id: "3", revision: "reviewed" };
  mock.service.modifierEcriture.mockResolvedValue(entry);
  mock.service.validerEcriture.mockResolvedValue(entry);
  mock.service.contrepasserEcriture.mockResolvedValue(entry);
  await data.modifierEcriture(entry);
  await data.supprimerEcriture(entry.id, entry.revision);
  await data.validerEcriture(entry.id, entry.revision);
  await data.contrepasserEcriture(entry.id, { dateEcriture: "2026-12-01" });
  expect(mock.service.modifierEcriture).toHaveBeenCalledWith(entry);
  expect(mock.service.supprimerEcriture).toHaveBeenCalledWith("3", "reviewed");
  expect(mock.service.validerEcriture).toHaveBeenCalledWith("3", "reviewed");
  expect(mock.service.contrepasserEcriture).toHaveBeenCalledWith("3", { dateEcriture: "2026-12-01" });
});

it.each([503, 422])("returns confirmed success when its register reload fails (HTTP %i), then requires reconciliation", async (status) => {
  const data = await loaded();
  const saved = { id: "new" };
  mock.service.creerEcriture.mockResolvedValue(saved);
  mock.service.chargerRegistre.mockRejectedValueOnce(new ServiceError("Données indisponibles ou incohérentes", status));
  await expect(data.creerEcriture({ referencePiece: "X" })).resolves.toBe(saved);
  await expect(data.creerEcriture({ referencePiece: "Y" })).rejects.toMatchObject({ statut: 409 });
  expect(mock.service.creerEcriture).toHaveBeenCalledTimes(1);
  await data.rafraichir();
  await expect(data.creerEcriture({ referencePiece: "Z" })).rejects.toMatchObject({ statut: 409 });
  data.confirmerRevue();
  await expect(data.creerEcriture({ referencePiece: "Z" })).resolves.toBe(saved);
});

it("propagates a rejected mutation without reporting success or retrying it", async () => {
  const data = await loaded();
  mock.service.creerEcriture.mockRejectedValueOnce(new ServiceError("invalid", 422));
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toMatchObject({ statut: 422 });
  expect(mock.service.chargerRegistre).toHaveBeenCalledTimes(1);
  expect(mock.service.creerEcriture).toHaveBeenCalledTimes(1);
});

it("does not replay an uncertain mutation and blocks writes until an explicit reload", async () => {
  const data = await loaded();
  mock.service.creerEcriture.mockRejectedValueOnce(new ServiceError("network unavailable"));
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toThrow("network unavailable");
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toMatchObject({ statut: 409 });
  expect(mock.service.creerEcriture).toHaveBeenCalledTimes(1);
  await data.rafraichir();
  await expect(data.creerEcriture({ referencePiece: "Y" })).rejects.toMatchObject({ statut: 409 });
  data.confirmerRevue();
  mock.service.creerEcriture.mockResolvedValue({ id: "new" });
  await data.creerEcriture({ referencePiece: "Y" });
});
it.each([500, 502, 503, 504, 507, 598, 412])("requires reconciliation and review after HTTP %i without replay", async (status) => {
  const data = await loaded();
  mock.service.creerEcriture.mockRejectedValueOnce(new ServiceError("write failed", status));
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toMatchObject({ statut: status });
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toMatchObject({ statut: 409 });
  await data.rafraichir();
  await expect(data.creerEcriture({ referencePiece: "X" })).rejects.toMatchObject({ statut: 409 });
  data.confirmerRevue();
  mock.service.creerEcriture.mockResolvedValueOnce({ id: "new" });
  await expect(data.creerEcriture({ referencePiece: "X" })).resolves.toEqual({ id: "new" });
  expect(mock.service.creerEcriture).toHaveBeenCalledTimes(2);
});

it("prevents overlapping writes and invalidates a read started before the write", async () => {
  const data = await loaded();
  const older = deferred(), write = deferred();
  mock.service.chargerRegistre.mockReturnValueOnce(older.promise);
  const pendingRead = data.rafraichir();
  mock.service.creerEcriture.mockReturnValueOnce(write.promise);
  const pendingWrite = data.creerEcriture({ referencePiece: "X" });
  await expect(data.creerEcriture({ referencePiece: "Y" })).rejects.toMatchObject({ statut: 409 });
  write.resolve({ id: "new" });
  await pendingWrite;
  older.resolve(register("old"));
  await pendingRead;
  expect(mock.service.chargerRegistre).toHaveBeenCalledTimes(3);
});

it("does not let old-session confirmations or responses update a new session", async () => {
  const data = await loaded();
  const pending = deferred();
  mock.service.creerEcriture.mockReturnValueOnce(pending.promise);
  const write = data.creerEcriture({ referencePiece: "X" });
  advanceSessionGeneration();
  mock.user = { id: "8" };
  const next = context();
  await next.rafraichir();
  pending.resolve({ id: "old" });
  await expect(write).rejects.toMatchObject({ statut: 409 });
  expect(mock.service.chargerRegistre).toHaveBeenLastCalledWith("8");
  await expect(data.creerCompte({})).rejects.toMatchObject({ statut: 409 });
});

it("ignores a register response started in a previous session", async () => {
  const oldRead = deferred();
  mock.service.chargerRegistre.mockReturnValueOnce(oldRead.promise);
  const old = context();
  const pending = old.rafraichir();
  advanceSessionGeneration();
  mock.user = { id: "8" };
  const next = await loaded();
  oldRead.resolve(register("old"));
  await pending;
  expect(mock.service.chargerRegistre).toHaveBeenLastCalledWith("8");
  await expect(old.modifierCompte({ id: "old" })).rejects.toMatchObject({ statut: 409 });
  mock.service.enregistrerCompte.mockResolvedValue({ id: "new" });
  await expect(next.modifierCompte({ id: "new" })).resolves.toEqual({ id: "new" });
});
