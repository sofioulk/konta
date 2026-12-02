import { beforeEach, describe, expect, it, vi } from "vitest";
import { utilisateurDemo } from "../mock/demoData";
import { ServiceError } from "../errors";
import { apiAuthService as auth } from "./apiService";
import { http } from "./httpClient";


beforeEach(() => vi.restoreAllMocks());

describe("confirmation Sanctum du profil", () => {
  const authenticate = (action) =>
    action === "connexion"
      ? auth.connexion("test@example.ma", "password")
      : auth.inscription("Test", "test@example.ma", "password");

  it.each(["connexion", "inscription"])(
    "confirme %s via /api/user même si la mutation renvoie HTTP 200",
    async (action) => {
      const get = vi.spyOn(http, "get").mockImplementation(async (url) => ({
        data: url === "/api/user" ? { data: utilisateurDemo } : null,
      }));
      vi.spyOn(http, "post").mockResolvedValue({
        status: 200,
        data: { message: "Authentifié" },
      });
      expect(await authenticate(action)).toEqual(utilisateurDemo);
      expect(get.mock.calls.map(([url]) => url)).toEqual([
        "/sanctum/csrf-cookie",
        "/api/user",
      ]);
    },
  );

  it.each(["connexion", "inscription"])(
    "ne valide pas %s si /api/user échoue ou renvoie un profil malformé",
    async (action) => {
      const get = vi.spyOn(http, "get").mockImplementation(async (url) => ({
        data: url === "/api/user" ? { message: "Succès" } : null,
      }));
      vi.spyOn(http, "post").mockResolvedValue({
        status: 200,
        data: { data: utilisateurDemo },
      });
      await expect(authenticate(action)).rejects.toMatchObject({ statut: 502 });
      get.mockImplementation(async (url) => {
        if (url === "/api/user") throw new ServiceError("Indisponible", 503);
        return { data: null };
      });
      await expect(authenticate(action)).rejects.toMatchObject({ statut: 503 });
    },
  );
});

