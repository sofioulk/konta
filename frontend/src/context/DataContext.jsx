import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { accountingService } from "@/services";
import { ServiceError, traduireErreur, lireErreurFormulaire } from "@/services/errors";
import { currentSessionGeneration } from "@/services/api/httpClient";
import { useAuth } from "./AuthContext";

const DataContext = createContext(null);
const emptyRegister = { comptes: [], journaux: [], ecritures: [] };

export function DataProvider({ children }) {
  const { utilisateur } = useAuth();
  const generation = currentSessionGeneration();
  return (
    <DataSession key={`${utilisateur?.id ?? "anonymous"}:${generation}`}
      ownerId={utilisateur?.id} generation={generation}>
      {children}
    </DataSession>
  );
}

function DataSession({ children, ownerId, generation }) {
  const [data, setData] = useState(emptyRegister);
  const [fraicheur, setFraicheur] = useState("loading");
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const [mutationEnCours, setMutationEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [erreurActualisation, setErreurActualisation] = useState(null);
  const [reviewRequired, setReviewRequired] = useState(false);
  const pendingTvaKey = `konta-tva-pending:${ownerId}`;
  const [tvaRecovery, setTvaRecovery] = useState(() => {
    try {
      const marker = sessionStorage.getItem(pendingTvaKey);
      return { kind: marker === null ? "none" : "restored", marker };
    } catch { return { kind: "storage", marker: null }; }
  });
  // Refs enforce immediate async guards; state exposes their result to the UI.
  const tvaOutcome = useRef(tvaRecovery);
  const tvaHistoryProof = useRef(null);
  const tvaHistoryVersion = useRef(0);
  const reviewPending = useRef(new Set());
  const freshness = useRef("loading");
  const version = useRef(0);
  const mounted = useRef(true);
  const hasLoaded = useRef(false);
  const mutationInFlight = useRef(false);
  const registerLoading = useRef(false);
  const active = () => mounted.current && generation === currentSessionGeneration();
  const changeTvaRecovery = (next) => {
    if (!active()) return;
    tvaHistoryProof.current = null;
    tvaOutcome.current = next;
    setTvaRecovery(next);
  };
  const requireReview = (source) => {
    reviewPending.current.add(source);
    setReviewRequired(true);
  };
  // An obsolete session must never touch storage. Match the exact operation marker as well.
  const clearTvaMarker = (marker) => {
    if (!active()) return false;
    try {
      if (sessionStorage.getItem(pendingTvaKey) !== marker) return false;
      if (marker !== null) sessionStorage.removeItem(pendingTvaKey);
      return sessionStorage.getItem(pendingTvaKey) === null;
    } catch { return false; }
  };
  const changeFreshness = (value) => {
    freshness.current = value;
    setFraicheur(value);
  };

  const loadRegister = useCallback(async (afterMutation = false, reviewSource = "accounting") => {
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    const requestVersion = ++version.current;
    registerLoading.current = true;
    const initial = !hasLoaded.current;
    if (initial) setChargement(true);
    else setActualisation(true);
    if (!afterMutation && freshness.current === "fresh") setErreurActualisation(null);
    const current = () => active() && requestVersion === version.current;
    try {
      const result = await accountingService.chargerRegistre(ownerId);
      if (current()) {
        setData(result);
        hasLoaded.current = true;
        changeFreshness("fresh");
        setErreur(null);
        setErreurActualisation(null);
      }
    } catch (error) {
      if (current()) {
        const message = lireErreurFormulaire(error).message;
        if (afterMutation) {
          requireReview(reviewSource);
        }
        changeFreshness(initial ? "error" : freshness.current === "uncertain" ? "uncertain" : "stale");
        if (initial) setErreur(message);
        else setErreurActualisation(afterMutation
          ? `Opération enregistrée, mais les données doivent être actualisées. ${message}`
          : freshness.current === "uncertain"
            ? `L’opération n’a pas pu être confirmée. Actualisez les données avant de poursuivre. ${message}`
            : `Données non vérifiées. Actualisez le registre. ${message}`);
      }
      throw error;
    } finally {
      if (current()) {
        registerLoading.current = false;
        setChargement(false);
        setActualisation(false);
      }
    }
  }, [ownerId, generation]);

  const rafraichir = useCallback(async () => {
    if (mutationInFlight.current)
      throw new ServiceError("Une opération comptable est en cours.", 409);
    return loadRegister();
  }, [loadRegister]);

  useEffect(() => {
    mounted.current = true;
    if (ownerId) void loadRegister().catch(() => {});
    return () => {
      mounted.current = false;
      version.current++;
    };
  }, [ownerId, loadRegister]);

  const mutate = async (request, reviewSource = "accounting") => {
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    if (mutationInFlight.current)
      throw new ServiceError("Une opération comptable est déjà en cours.", 409);
    if (freshness.current !== "fresh" || reviewPending.current.size)
      throw new ServiceError("Actualisez le registre avant de continuer.", 409);
    mutationInFlight.current = true;
    tvaHistoryProof.current = null;
    tvaHistoryVersion.current++;
    version.current++; // Invalidate reads started before this write.
    registerLoading.current = false;
    setActualisation(false);
    setMutationEnCours(true);
    try {
      const result = await request();
      if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
      const refreshReviewSource = reviewSource === "tva" && tvaOutcome.current.kind === "none"
        ? "accounting" : reviewSource;
      try {
        await loadRegister(true, refreshReviewSource);
      } catch {
        // The write was confirmed. Keep its result and the last coherent register.
      }
      if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
      return result;
    } catch (error) {
      const status = traduireErreur(error).statut;
      if (active() && (status == null || status >= 500 || status === 408 || status === 412)) {
        changeFreshness(status === 412 ? "stale" : "uncertain");
        requireReview(reviewSource);
        setErreurActualisation(
          status === 412
            ? "L’écriture a changé. Rechargez le registre et examinez sa version actuelle avant une nouvelle action."
            : "Résultat de l’opération incertain. Rechargez le registre avant toute autre action.",
        );
      }
      throw error;
    } finally {
      mutationInFlight.current = false;
      if (active()) setMutationEnCours(false);
    }
  };

  const chargerHistoriqueTva = useCallback(async () => {
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    const requestVersion = ++tvaHistoryVersion.current;
    const recovery = tvaOutcome.current;
    tvaHistoryProof.current = null;
    let matchingMarker = false;
    let observedMarker;
    try {
      observedMarker = sessionStorage.getItem(pendingTvaKey);
      // A failed cleanup may already have removed the marker before its read-back failed.
      matchingMarker = observedMarker === null || observedMarker === recovery.marker;
    }
    catch { /* History remains consultable even when browser storage is unavailable. */ }
    const items = await accountingService.listerRecapitulatifsTva(ownerId);
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    if (requestVersion === tvaHistoryVersion.current && recovery === tvaOutcome.current &&
        recovery.kind !== "none" && recovery.kind !== "pending" && !mutationInFlight.current && matchingMarker) {
      try {
        if (sessionStorage.getItem(pendingTvaKey) === observedMarker)
          tvaHistoryProof.current = { recovery, marker: observedMarker };
      } catch { /* Reconciliation remains blocked. */ }
    }
    return items;
  }, [ownerId, generation]);

  const confirmerResultatTva = () => {
    const recovery = tvaOutcome.current;
    const historyProof = tvaHistoryProof.current;
    if (!active() || mutationInFlight.current || registerLoading.current || freshness.current !== "fresh" ||
        recovery.kind === "none" || recovery.kind === "pending" || historyProof?.recovery !== recovery)
      throw new ServiceError("Actualisez l’historique TVA et le registre, puis attendez leur chargement avant de confirmer.", 409);
    if (!clearTvaMarker(historyProof.marker))
      throw new ServiceError("Le suivi local est indisponible ou a changé. La génération reste bloquée ; rétablissez le stockage puis actualisez ou rechargez la page.", 409);
    changeTvaRecovery({ kind: "none", marker: null });
    // A TVA reconciliation cannot acknowledge an unrelated accounting operation.
    reviewPending.current.delete("tva");
    setReviewRequired(reviewPending.current.size > 0);
    if (!reviewPending.current.size) setErreurActualisation(null);
    return true;
  };

  const confirmerRevue = () => {
    if (active() && freshness.current === "fresh" && !registerLoading.current && !mutationInFlight.current) {
      reviewPending.current.delete("accounting");
      setReviewRequired(reviewPending.current.size > 0);
    }
  };

  const creerRecapitulatifTva = async (request) => {
    if (tvaOutcome.current.kind !== "none")
      throw new ServiceError("Vérifiez l’historique TVA avant une nouvelle génération.", 409);
    let submitted = false;
    let marker = null;
    try {
      return await mutate(async () => {
        try {
          const existing = sessionStorage.getItem(pendingTvaKey);
          if (existing !== null) {
            changeTvaRecovery({ kind: "restored", marker: existing });
            throw new ServiceError("Un suivi TVA précédent doit être vérifié avant tout nouvel envoi.", 409);
          }
          // Only an opaque operation identifier is stored, never accounting data or session secrets.
          marker = crypto.randomUUID();
          sessionStorage.setItem(pendingTvaKey, marker);
          if (sessionStorage.getItem(pendingTvaKey) !== marker) throw new Error("Marker not stored");
        } catch (error) {
          if (error instanceof ServiceError) throw error;
          changeTvaRecovery({ kind: "storage", marker });
          throw new ServiceError("Aucun envoi effectué : impossible d’établir le suivi local de génération. Vérifiez le stockage du navigateur.", 409);
        }
        changeTvaRecovery({ kind: "pending", marker });
        submitted = true;
        const saved = await accountingService.creerRecapitulatifTva(request, ownerId);
        if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
        const cleared = clearTvaMarker(marker);
        changeTvaRecovery({ kind: cleared ? "none" : "cleanup", marker: cleared ? null : marker });
        return saved;
      }, "tva");
    } catch (error) {
      const status = traduireErreur(error).statut;
      if (submitted && active()) {
        if (status == null || status >= 500 || status === 408)
          changeTvaRecovery({ kind: "uncertain", marker });
        else {
          const cleared = clearTvaMarker(marker);
          changeTvaRecovery({ kind: cleared ? "none" : "storage", marker: cleared ? null : marker });
        }
      }
      throw error;
    }
  };

  const value = {
    ...data,
    fraicheur,
    registreVide: fraicheur === "fresh" &&
      !data.comptes.length && !data.journaux.length && !data.ecritures.length,
    chargement,
    actualisation,
    mutationEnCours,
    erreur,
    erreurActualisation,
    reviewRequired,
    tvaRecovery,
    chargerHistoriqueTva,
    confirmerResultatTva,
    confirmerRevue,
    rafraichir,
    creerCompte: (compte) => mutate(() => accountingService.enregistrerCompte(compte, false)),
    modifierCompte: (compte) => mutate(() => accountingService.enregistrerCompte(compte, true)),
    supprimerCompte: (id) => mutate(() => accountingService.supprimerCompte(id)),
    creerEcriture: (entry) => mutate(() => accountingService.creerEcriture(entry)),
    modifierEcriture: (entry) => mutate(() => accountingService.modifierEcriture(entry)),
    supprimerEcriture: (id, revision) => mutate(() => accountingService.supprimerEcriture(id, revision)),
    validerEcriture: (id, revision) => mutate(() => accountingService.validerEcriture(id, revision)),
    contrepasserEcriture: (id, metadata) => mutate(() => accountingService.contrepasserEcriture(id, metadata)),
    creerRecapitulatifTva,
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => {
  const value = useContext(DataContext);
  if (!value) throw new Error("DataProvider manquant");
  return value;
};
