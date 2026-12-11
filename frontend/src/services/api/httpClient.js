import axios from "axios";
import { ServiceError, traduireErreur } from "@/services/errors";

const sessionListeners = new Set();
let sessionGeneration = 0;
let expectedOwnerId = null;
export const setExpectedOwnerId = (id) => { expectedOwnerId = id; };
export const currentSessionGeneration = () => sessionGeneration;
export const advanceSessionGeneration = () => ++sessionGeneration;
export const onSessionExpired = (listener) => {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
};

const sessionSetupPaths = new Set([
  "/sanctum/csrf-cookie",
  "/api/login",
  "/api/register",
]);

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000",
  timeout: 15000,
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json" },
});
http.interceptors.request.use((config) => {
  config.kontaSessionGeneration = sessionGeneration;
  const discoveringSession =
    config.url === "/api/user" && config.method?.toLowerCase() === "get";
  if (expectedOwnerId && !sessionSetupPaths.has(config.url) && !discoveringSession &&
      !config.headers.has("X-Konta-Expected-User")) {
    config.headers.set("X-Konta-Expected-User", expectedOwnerId);
  }
  return config;
}, undefined, { synchronous: true });
http.interceptors.response.use(
  (r) => r,
  (e) => {
    const error = traduireErreur(e);
    const url = e.config?.url;
    const initialUserCheck =
      url === "/api/user" && e.config?.method?.toLowerCase() === "get";
    const sessionChanged = error.statut === 409 && error.donnees?.code === "SESSION_CHANGED";
    if (
      e.config?.kontaSessionGeneration === sessionGeneration && (
        sessionChanged || (
          (error.statut === 401 || error.statut === 419) &&
          !sessionSetupPaths.has(url) && url !== "/api/logout" && !initialUserCheck
        )
      )
    ) {
      // A stale CSRF token is never repaired by replaying a mutation.
      for (const listener of sessionListeners)
        listener(error, e.config.kontaSessionGeneration);
    }
    return Promise.reject(error);
  },
);
export const csrf = async () => {
  const generation = sessionGeneration;
  const response = await http.get("/sanctum/csrf-cookie");
  // Do not start a login, registration or logout retry after its session was superseded.
  if (generation !== sessionGeneration)
    throw new ServiceError("La session a changé. Réessayez.", 409, undefined, { code: "SESSION_CHANGED" });
  return response;
};
