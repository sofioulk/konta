import axios from "axios";
import { traduireErreur } from "@/services/errors";

const sessionListeners = new Set();
export const onSessionExpired = (listener) => {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
};

const authPaths = new Set([
  "/sanctum/csrf-cookie",
  "/api/login",
  "/api/register",
  "/api/logout",
]);

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000",
  timeout: 15000,
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json" },
});
http.interceptors.response.use(
  (r) => r,
  (e) => {
    const error = traduireErreur(e);
    const url = e.config?.url;
    const initialUserCheck =
      url === "/api/user" && e.config?.method?.toLowerCase() === "get";
    if (
      (error.statut === 401 || error.statut === 419) &&
      !authPaths.has(url) &&
      !initialUserCheck
    ) {
      // A stale CSRF token is never repaired by replaying a mutation.
      for (const listener of sessionListeners) listener(error);
    }
    return Promise.reject(error);
  },
);
export const csrf = () => http.get("/sanctum/csrf-cookie");
