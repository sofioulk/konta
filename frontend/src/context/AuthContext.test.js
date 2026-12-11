import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthProvider, useAuth } from "./AuthContext";
import { advanceSessionGeneration } from "@/services/api/httpClient";

const service = vi.hoisted(() => ({
  utilisateur: vi.fn(), connexion: vi.fn(), inscription: vi.fn(),
  modifierProfil: vi.fn(), deconnexion: vi.fn(),
}));
vi.mock("@/services", () => ({ authService: service }));

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
const context = () => {
  let auth;
  function Capture() {
    auth = useAuth();
    return null;
  }
  renderToStaticMarkup(<AuthProvider><Capture /></AuthProvider>);
  return auth;
};

beforeEach(() => vi.resetAllMocks());

it("sérialise les transitions même si la page d'authentification change", async () => {
  const pending = deferred();
  service.connexion.mockReturnValueOnce(pending.promise);
  const auth = context();
  const login = auth.connexion("a@example.ma", "secret");
  await expect(auth.inscription("A", "b@example.ma", "password", "password"))
    .rejects.toMatchObject({ statut: 409 });
  await expect(auth.deconnexion()).rejects.toMatchObject({ statut: 409 });
  expect(service.inscription).not.toHaveBeenCalled();
  expect(service.deconnexion).not.toHaveBeenCalled();
  pending.resolve({ id: "1" });
  await expect(login).resolves.toEqual({ id: "1" });
});

it("refuse un profil revenu après un changement de session", async () => {
  const pending = deferred();
  service.modifierProfil.mockReturnValueOnce(pending.promise);
  const auth = context();
  const update = auth.modifierProfil("A", null);
  advanceSessionGeneration();
  pending.resolve({ id: "1", nom: "Ancien" });
  await expect(update).rejects.toMatchObject({ statut: 409 });
});

it.each(["connexion", "inscription"])("refuse un résultat %s devenu obsolète", async (operation) => {
  const pending = deferred();
  service[operation].mockReturnValueOnce(pending.promise);
  const auth = context();
  const request = operation === "connexion"
    ? auth.connexion("a@example.ma", "secret")
    : auth.inscription("A", "a@example.ma", "secret", "secret");
  advanceSessionGeneration();
  pending.resolve({ id: "1" });
  await expect(request).rejects.toMatchObject({ statut: 409 });
});

it.each(["", "invalid", "01"])("bloque une déconnexion persistée invalide (%s)", async (marker) => {
  vi.stubGlobal("window", { sessionStorage: { getItem: () => marker } });
  try {
    const auth = context();
    expect(auth.sessionChanged).toBe(true);
    expect(auth.utilisateur).toBeNull();
    await expect(auth.connexion("a@example.ma", "secret")).rejects.toMatchObject({ statut: 409 });
    expect(service.connexion).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("reprend une déconnexion non confirmée après rechargement sans restaurer l'accès", async () => {
  const storage = { getItem: vi.fn(() => "7"), setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal("window", { sessionStorage: storage });
  try {
    service.deconnexion.mockRejectedValueOnce(new Error("Network unavailable"));
    const auth = context();
    expect(auth.logoutUnconfirmed).toBe(true);
    expect(auth.utilisateur).toBeNull();
    await expect(auth.connexion("a@example.ma", "secret")).rejects.toMatchObject({ statut: 409 });
    await expect(auth.reessayerDeconnexion()).resolves.toBe(false);
    expect(service.deconnexion).toHaveBeenCalledWith("7", { verifierSession: true });
    expect(service.utilisateur).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
    service.deconnexion.mockResolvedValueOnce();
    await expect(auth.reessayerDeconnexion()).resolves.toBe(true);
    expect(service.deconnexion).toHaveBeenCalledTimes(2);
    expect(storage.removeItem).toHaveBeenCalledWith("konta-pending-logout");
  } finally {
    vi.unstubAllGlobals();
  }
});
