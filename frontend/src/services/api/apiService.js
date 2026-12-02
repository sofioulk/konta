import { ServiceError } from "@/services/errors";
import {
  compteMutation,
  declarationTvaMutation,
  ecritureMutation,
} from "@/services/mutationDtos";
import { csrf, http } from "./httpClient";
import { chargerCollection } from "./collections";
import {
  normaliserCompte,
  normaliserBalance,
  normaliserDeclarationTva,
  normaliserEcriture,
  normaliserGrandLivre,
  normaliserJournal,
  normaliserRapportJournal,
  normaliserResumeTva,
  normaliserUtilisateur,
} from "./normalize";
const data = (r) =>
  r.data !== null && typeof r.data === "object" && "data" in r.data
    ? r.data.data
    : r.data;
export const apiAccountingService = {
  async rapportJournal(periode) {
    return normaliserRapportJournal(
      data(await http.get("/api/rapports/journal", { params: periode })),
    );
  },
  async rapportGrandLivre(compteId, periode) {
    return normaliserGrandLivre(
      data(
        await http.get("/api/rapports/grand-livre", {
          params: { ...periode, compteId },
        }),
      ),
    );
  },
  async rapportBalance(periode) {
    return normaliserBalance(
      data(await http.get("/api/rapports/balance", { params: periode })),
    );
  },
  async resumeTva(periode) {
    return normaliserResumeTva(
      data(await http.get("/api/tva/resume", { params: periode })),
    );
  },
  async listerComptes() {
    return (await chargerCollection("/api/comptes")).map(normaliserCompte);
  },
  async enregistrerCompte(compte, existe = false) {
    return normaliserCompte(
      data(
        existe
          ? await http.put(
              "/api/comptes/" + encodeURIComponent(compte.id),
              compteMutation(compte),
            )
          : await http.post("/api/comptes", compteMutation(compte)),
      ),
    );
  },
  async supprimerCompte(id) {
    await http.delete("/api/comptes/" + encodeURIComponent(id));
  },
  async listerJournaux() {
    return (await chargerCollection("/api/journaux")).map(normaliserJournal);
  },
  async listerEcritures() {
    return (await chargerCollection("/api/ecritures")).map(normaliserEcriture);
  },
  async obtenirEcriture(id) {
    return normaliserEcriture(
      data(await http.get(`/api/ecritures/${encodeURIComponent(id)}`)),
    );
  },
  async creerEcriture(e) {
    return normaliserEcriture(
      data(await http.post("/api/ecritures", ecritureMutation(e))),
    );
  },
  async modifierEcriture(e) {
    return normaliserEcriture(
      data(
        await http.put(
          `/api/ecritures/${encodeURIComponent(e.id)}`,
          ecritureMutation(e),
        ),
      ),
    );
  },
  async supprimerEcriture(id) {
    await http.delete(`/api/ecritures/${encodeURIComponent(id)}`);
  },
  async listerDeclarationsTva() {
    return (await chargerCollection("/api/declarations-tva")).map(
      normaliserDeclarationTva,
    );
  },
  async creerDeclarationTva(d) {
    return normaliserDeclarationTva(
      data(await http.post("/api/declarations-tva", declarationTvaMutation(d))),
    );
  },
};
export const apiAuthService = {
  async modifierProfil(nom, email) {
    return normaliserUtilisateur(
      data(await http.patch("/api/user", { nom, email })),
    );
  },
  async utilisateur() {
    try {
      return normaliserUtilisateur(data(await http.get("/api/user")));
    } catch (e) {
      if (e instanceof ServiceError && e.statut === 401) return null;
      throw e;
    }
  },
  async connexion(email, motDePasse) {
    await csrf();
    await http.post("/api/login", {
      email,
      password: motDePasse,
    });
    return normaliserUtilisateur(data(await http.get("/api/user")));
  },
  async inscription(nom, email, motDePasse) {
    await csrf();
    await http.post("/api/register", {
      name: nom,
      email,
      password: motDePasse,
      password_confirmation: motDePasse,
    });
    return normaliserUtilisateur(data(await http.get("/api/user")));
  },
  async deconnexion() {
    await http.post("/api/logout");
  },
};
