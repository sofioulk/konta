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

const C = createContext(null);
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
  const [tvaOutcomeUncertain, setTvaOutcomeUncertain] = useState(() => {
    try { return typeof sessionStorage !== "undefined" && sessionStorage.getItem(pendingTvaKey) !== null; }
    catch { return true; }
  });
  // Store only an owner-scoped pending marker, never amounts or session secrets.
  const rememberTvaOutcome = (pending) => {
    try {
      if (typeof sessionStorage !== "undefined") {
        if (pending) sessionStorage.setItem(pendingTvaKey, "pending");
        else sessionStorage.removeItem(pendingTvaKey);
      }
      setTvaOutcomeUncertain(pending);
      return true;
    } catch {
      setTvaOutcomeUncertain(true);
      return false;
    }
  };
  const reviewPending = useRef(false);
  const freshness = useRef("loading");
  const version = useRef(0);
  const mounted = useRef(true);
  const hasLoaded = useRef(false);
  const mutationInFlight = useRef(false);
  const active = () => mounted.current && generation === currentSessionGeneration();
  const changeFreshness = (value) => {
    freshness.current = value;
    setFraicheur(value);
  };

  const loadRegister = useCallback(async (afterMutation = false) => {
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    const requestVersion = ++version.current;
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
          reviewPending.current = true;
          setReviewRequired(true);
        }
        changeFreshness(initial ? "error" : freshness.current === "uncertain" ? "uncertain" : "stale");
        if (initial) setErreur(message);
        else setErreurActualisation(afterMutation
          ? `Opération enregistrée, mais les données doivent être actualisées. ${message}`
          : freshness.current === "uncertain"
            ? `Résultat de l’opération toujours incertain. Rechargez le registre. ${message}`
            : `Données non vérifiées. Actualisez le registre. ${message}`);
      }
      throw error;
    } finally {
      if (current()) {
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

  const mutate = async (request) => {
    if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
    if (mutationInFlight.current)
      throw new ServiceError("Une opération comptable est déjà en cours.", 409);
    if (freshness.current !== "fresh" || reviewPending.current)
      throw new ServiceError("Actualisez le registre avant de continuer.", 409);
    mutationInFlight.current = true;
    version.current++; // Invalidate reads started before this write.
    setActualisation(false);
    setMutationEnCours(true);
    try {
      const result = await request();
      if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
      try {
        await loadRegister(true);
      } catch {
        // The write was confirmed. Keep its result and the last coherent register.
      }
      if (!active()) throw new ServiceError("La session a changé. Réessayez.", 409);
      return result;
    } catch (error) {
      const status = traduireErreur(error).statut;
      if (active() && (status == null || status >= 500 || status === 408 || status === 412)) {
        changeFreshness(status === 412 ? "stale" : "uncertain");
        reviewPending.current = true;
        setReviewRequired(true);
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
    tvaOutcomeUncertain,
    confirmerResultatTva: () => rememberTvaOutcome(false),
    confirmerRevue: () => {
      if (freshness.current === "fresh") {
        reviewPending.current = false;
        setReviewRequired(false);
      }
    },
    rafraichir,
    creerCompte: (compte) => mutate(() => accountingService.enregistrerCompte(compte, false)),
    modifierCompte: (compte) => mutate(() => accountingService.enregistrerCompte(compte, true)),
    supprimerCompte: (id) => mutate(() => accountingService.supprimerCompte(id)),
    creerEcriture: (entry) => mutate(() => accountingService.creerEcriture(entry)),
    modifierEcriture: (entry) => mutate(() => accountingService.modifierEcriture(entry)),
    supprimerEcriture: (id, revision) => mutate(() => accountingService.supprimerEcriture(id, revision)),
    validerEcriture: (id, revision) => mutate(() => accountingService.validerEcriture(id, revision)),
    contrepasserEcriture: (id, metadata) => mutate(() => accountingService.contrepasserEcriture(id, metadata)),
    creerDeclarationTva: async (request) => {
      if (tvaOutcomeUncertain)
        throw new ServiceError("Vérifiez l’historique TVA avant une nouvelle génération.", 409);
      let started = false;
      try {
        return await mutate(async () => {
          started = true;
          if (!rememberTvaOutcome(true))
            throw new ServiceError("Le suivi de génération est indisponible dans ce navigateur.", 409);
          const saved = await accountingService.creerDeclarationTva(request, ownerId);
          rememberTvaOutcome(false);
          return saved;
        });
      } catch (error) {
        const status = traduireErreur(error).statut;
        if (started && active()) {
          if (status == null || status >= 500 || status === 408) rememberTvaOutcome(true);
          else rememberTvaOutcome(false);
        }
        throw error;
      }
    },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const useData = () => {
  const value = useContext(C);
  if (!value) throw new Error("DataProvider manquant");
  return value;
};
