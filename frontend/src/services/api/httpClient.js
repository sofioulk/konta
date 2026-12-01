import axios from "axios";
import { traduireErreur } from "@/services/errors";
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000",
  timeout: 15000,
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json" },
});
http.interceptors.response.use(
  (r) => r,
  (e) => Promise.reject(traduireErreur(e)),
);
export const csrf = () => http.get("/sanctum/csrf-cookie");
