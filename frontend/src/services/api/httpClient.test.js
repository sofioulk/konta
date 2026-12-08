import { AxiosError } from "axios";
import { expect, it, vi } from "vitest";
import { advanceSessionGeneration, http, onSessionExpired } from "./httpClient";

const rejectWith = (url, status, method = "get", attempt = vi.fn()) =>
  http.request({
    url,
    method,
    adapter: (config) => {
      attempt();
      return Promise.reject(
        new AxiosError("Server error", "ERR_BAD_RESPONSE", config, null, {
          config,
          status,
          statusText: "Error",
          headers: {},
          data: {},
        }),
      );
    },
  });

it.each([401, 419])(
  "signale HTTP %i sur une requête protégée sans rejouer la mutation",
  async (status) => {
    const listener = vi.fn();
    const attempt = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    try {
      await expect(
        rejectWith("/api/ecritures", status, "post", attempt),
      ).rejects.toMatchObject({ statut: status });
      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0][0].statut).toBe(status);
      expect(attempt).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
    }
  },
);

it.each([
  ["/api/user", "get", 401],
  ["/api/login", "post", 401],
  ["/api/register", "post", 419],
  ["/api/logout", "post", 419],
  ["/sanctum/csrf-cookie", "get", 419],
  ["/api/comptes", "get", 403],
])(
  "ne termine pas la session pour %s %s HTTP %i",
  async (url, method, status) => {
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    try {
      await expect(rejectWith(url, status, method)).rejects.toMatchObject({
        statut: status,
      });
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  },
);

it.each([401, 419])("ignore un HTTP %i issu d'une ancienne session", async (status) => {
  const listener = vi.fn();
  const unsubscribe = onSessionExpired(listener);
  let failRequest;
  try {
    const pending = http.request({
      url: "/api/ecritures", method: "post",
      adapter: (config) => new Promise((_, reject) => {
        failRequest = () => reject(new AxiosError("Old session", "ERR_BAD_RESPONSE", config, null, {
          config, status, statusText: "Error", headers: {}, data: {},
        }));
      }),
    });
    advanceSessionGeneration();
    failRequest();
    await expect(pending).rejects.toMatchObject({ statut: status });
    expect(listener).not.toHaveBeenCalled();
  } finally {
    unsubscribe();
  }
});
