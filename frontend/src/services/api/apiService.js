import { ServiceError } from "@/services/errors";
import { csrf, http } from "./httpClient";
const data = (r) =>
  r.data !== null && typeof r.data === "object" && "data" in r.data
    ? r.data.data
    : r.data;
export const apiAccountingService = {
  async rapportJournal(periode) {
    return data(await http.get("/api/rapports/journal", { params: periode }));
  },
  async rapportGrandLivre(compteId, periode) {
    return data(
      await http.get("/api/rapports/grand-livre", {
        params: { ...periode, compteId },
      }),
    );
  },
  async rapportBalance(periode) {
    return data(await http.get("/api/rapports/balance", { params: periode }));
  },
  async resumeTva(periode) {
    return data(await http.get("/api/tva/resume", { params: periode }));
  },
  async listerComptes() {
    return data(await http.get("/api/comptes"));
  },
  async enregistrerCompte(compte, existe = false) {
    return data(
      existe
        ? await http.put(
            "/api/comptes/" + encodeURIComponent(compte.id),
            compte,
          )
        : await http.post("/api/comptes", compte),
    );
  },
  async supprimerCompte(id) {
    await http.delete("/api/comptes/" + encodeURIComponent(id));
  },
  async listerJournaux() {
    return data(await http.get("/api/journaux"));
  },
  async listerEcritures() {
    return data(await http.get("/api/ecritures"));
  },
  async obtenirEcriture(id) {
    return data(await http.get(`/api/ecritures/${encodeURIComponent(id)}`));
  },
  async creerEcriture(e) {
    return data(await http.post("/api/ecritures", e));
  },
  async modifierEcriture(e) {
    return data(
      await http.put(`/api/ecritures/${encodeURIComponent(e.id)}`, e),
    );
  },
  async supprimerEcriture(id) {
    await http.delete(`/api/ecritures/${encodeURIComponent(id)}`);
  },
  async listerDeclarationsTva() {
    return data(await http.get("/api/declarations-tva"));
  },
  async creerDeclarationTva(d) {
    return data(await http.post("/api/declarations-tva", d));
  },
};
export const apiAuthService = {
  async modifierProfil(nom, email) {
    return data(await http.patch("/api/user", { nom, email }));
  },
  async utilisateur() {
    try {
      return data(await http.get("/api/user"));
    } catch (e) {
      if (e instanceof ServiceError && e.statut === 401) return null;
      throw e;
    }
  },
  async connexion(email, motDePasse) {
    await csrf();
    const response = await http.post("/api/login", {
      email,
      password: motDePasse,
    });
    return response.status === 204 || !response.data
      ? data(await http.get("/api/user"))
      : data(response);
  },
  async inscription(nom, email, motDePasse) {
    await csrf();
    const response = await http.post("/api/register", {
      name: nom,
      email,
      password: motDePasse,
      password_confirmation: motDePasse,
    });
    return response.status === 204 || !response.data
      ? data(await http.get("/api/user"))
      : data(response);
  },
  async deconnexion() {
    await http.post("/api/logout");
  },
};
