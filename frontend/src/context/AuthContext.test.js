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

it("ne présente pas une déconnexion serveur échouée comme confirmée", async () => {
  service.deconnexion.mockRejectedValueOnce(new Error("Network unavailable"));
  const auth = context();
  await expect(auth.deconnexion()).resolves.toBe(false);
  expect(service.deconnexion).toHaveBeenCalledOnce();
  await auth.reessayerSession();
  expect(service.utilisateur).not.toHaveBeenCalled();
  await expect(auth.connexion("a@example.ma", "secret")).rejects.toMatchObject({ statut: 409 });
  service.deconnexion.mockResolvedValueOnce();
  await expect(auth.reessayerDeconnexion()).resolves.toBe(true);
  expect(service.deconnexion).toHaveBeenCalledTimes(2);
});
