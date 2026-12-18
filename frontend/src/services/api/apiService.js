import { ServiceError } from "@/services/errors";
import {
  compteMutation,
  recapitulatifTvaMutation,
  ecritureMutation,
  metadataMutation,
} from "@/services/requestPayloads";
import { csrf, http } from "./httpClient";
import { chargerCollection, verifierCollection } from "./collections";
import {
  id,
  normaliserCompte,
  normaliserRecapitulatifTva,
  normaliserEcriture,
  normaliserJournal,
  normaliserUtilisateur,
} from "./normalize";
const data = (response) => response.data;
const entryPath = (value) => `/api/ecritures/${encodeURIComponent(id(value, "ecriture.id"))}`;
const accountPath = (value) => `/api/comptes/${encodeURIComponent(id(value, "compte.id"))}`;
const revisionHeader = (revision) => {
  if (typeof revision !== "string" || !revision)
    throw new ServiceError("Actualisez l’écriture pour confirmer sa version.", 428);
  return { headers: { "If-Match": `"${revision}"` } };
};
export const apiAccountingService = {
  async enregistrerCompte(compte, existe = false) {
    return normaliserCompte(
      data(
        existe
          ? await http.put(
              accountPath(compte.id),
              compteMutation(compte),
            )
          : await http.post("/api/comptes", compteMutation(compte)),
      ),
    );
  },
  async supprimerCompte(id) {
    await http.delete(accountPath(id));
  },
  async chargerRegistre(utilisateurId) {
    const owner = id(utilisateurId, "utilisateur.id");
    const response = data(await http.get("/api/registre"));
    if (!response || typeof response !== "object" || Array.isArray(response))
      throw new ServiceError("Impossible de vérifier les données comptables.", 502);
    if (id(response.utilisateurId, "registre.utilisateurId") !== owner)
      throw new ServiceError("Impossible de vérifier les données de votre espace comptable.", 502);
    const comptes = verifierCollection(response.comptes, "registre.comptes").map(normaliserCompte);
    const journaux = verifierCollection(response.journaux, "registre.journaux").map(normaliserJournal);
    const ecritures = verifierCollection(response.ecritures, "registre.ecritures").map(normaliserEcriture);
    const accountIds = new Set(comptes.map((account) => account.id));
    const journalIds = new Set(journaux.map((journal) => journal.id));
    const entriesById = new Map(ecritures.map((entry) => [entry.id, entry]));
    for (const entry of ecritures) {
      if (entry.utilisateurId !== owner || !journalIds.has(entry.journalId) ||
          entry.lignes.some((line) => !accountIds.has(line.compteId)))
        throw new ServiceError("Impossible de vérifier les références ou le propriétaire des données comptables.", 502);
      if (entry.contrepassationDeId !== null &&
          !entriesById.get(entry.contrepassationDeId)?.validatedAt)
        throw new ServiceError("Impossible de vérifier les écritures de contrepassation.", 502);
    }
    return { comptes, journaux, ecritures };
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
          entryPath(e.id),
          e.contrepassationDeId == null ? ecritureMutation(e) : metadataMutation(e, true),
          revisionHeader(e.revision),
        ),
      ),
    );
  },
  async supprimerEcriture(id, revision) {
    await http.delete(entryPath(id), revisionHeader(revision));
  },
  async validerEcriture(id, revision) {
    return normaliserEcriture(data(await http.post(
      entryPath(id) + "/valider", undefined, revisionHeader(revision),
    )));
  },
  async contrepasserEcriture(id, metadata) {
    return normaliserEcriture(data(await http.post(
      entryPath(id) + "/contrepasser", metadataMutation(metadata),
    )));
  },
  async listerRecapitulatifsTva(utilisateurId) {
    const owner = id(utilisateurId, "utilisateur.id");
    const history = (await chargerCollection("/api/declarations-tva")).map(
      normaliserRecapitulatifTva,
    );
    if (history.some((snapshot) => snapshot.utilisateurId !== owner))
      throw new ServiceError("Impossible de vérifier votre historique TVA.", 502);
    return history;
  },
  async creerRecapitulatifTva(d, utilisateurId) {
    const owner = id(utilisateurId, "utilisateur.id");
    const request = recapitulatifTvaMutation(d);
    const snapshot = normaliserRecapitulatifTva(
      data(await http.post("/api/declarations-tva", request)),
    );
    if (snapshot.utilisateurId !== owner ||
        snapshot.periodeDebut !== request.periodeDebut || snapshot.periodeFin !== request.periodeFin ||
        snapshot.tvaCollecteeCentimes !== request.tvaFactureeAttendueCentimes ||
        snapshot.tvaDeductibleCentimes !== request.tvaRecuperableAttendueCentimes)
      throw new ServiceError("Le récapitulatif enregistré ne correspond pas aux montants confirmés. Vérifiez l’historique avant de réessayer.", 502);
    return snapshot;
  },
};
export const apiAuthService = {
  async modifierProfil(nom, nomEntreprise) {
    return normaliserUtilisateur(
      data(await http.patch("/api/user", {
        nom,
        nomEntreprise,
      })),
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
    return normaliserUtilisateur(data(await http.post("/api/login", {
      email,
      password: motDePasse,
    })));
  },
  async inscription(nom, email, motDePasse, confirmation) {
    await csrf();
    return normaliserUtilisateur(data(await http.post("/api/register", {
      name: nom,
      email,
      password: motDePasse,
      password_confirmation: confirmation,
    })));
  },
  async deconnexion(utilisateurId, { verifierSession = false } = {}) {
    const ownerId = id(utilisateurId, "utilisateur.id");
    if (verifierSession) {
      await csrf();
      const user = await apiAuthService.utilisateur();
      if (!user) return;
      if (user.id !== ownerId)
        throw new ServiceError(
          "La session appartient désormais à un autre compte. Confirmez pour continuer avec ce compte.",
          409, undefined, { code: "SESSION_CHANGED" },
        );
    }
    await http.post("/api/logout", undefined, {
      headers: { "X-Konta-Expected-User": ownerId },
    });
  },
};
