import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { accountingService } from "@/services";
import { traduireErreur } from "@/services/errors";
import { useAuth } from "./AuthContext";
const C = createContext(null);
export function DataProvider({ children }) {
  const { utilisateur } = useAuth();
  return (
    <DataSession key={utilisateur?.id ?? "anonymous"}>{children}</DataSession>
  );
}
function DataSession({ children }) {
  const { utilisateur } = useAuth();
  const [data, setData] = useState({
    comptes: [],
    journaux: [],
    ecritures: [],
  });
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [erreurActualisation, setErreurActualisation] = useState(null);
  const version = useRef(0);
  const mounted = useRef(false);
  const hasLoaded = useRef(false);
  const chargerDonnees = async () => {
    const [comptes, journaux, ecritures] = await Promise.all([
      accountingService.listerComptes(),
      accountingService.listerJournaux(),
      accountingService.listerEcritures(),
    ]);
    return { comptes, journaux, ecritures };
  };
  const rafraichir = useCallback(async () => {
    const requestVersion = ++version.current;
    const initial = !hasLoaded.current;
    if (initial) setChargement(true);
    else setActualisation(true);
    setErreurActualisation(null);
    try {
      const result = await chargerDonnees();
      if (mounted.current && requestVersion === version.current) {
        setData(result);
        setErreur(null);
        hasLoaded.current = true;
      }
    } catch (e) {
      if (mounted.current && requestVersion === version.current) {
        if (initial) setErreur(traduireErreur(e).message);
        else setErreurActualisation(traduireErreur(e).message);
      }
      throw e;
    } finally {
      if (mounted.current && requestVersion === version.current) {
        setChargement(false);
        setActualisation(false);
      }
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    if (!utilisateur) return;
    void rafraichir().catch(() => {});
    return () => {
      mounted.current = false;
      version.current++;
    };
  }, [utilisateur?.id, rafraichir]);
  const enregistrer = async (e) => {
    version.current++;
    setActualisation(false);
    const saved = data.ecritures.some((x) => x.id === e.id)
      ? await accountingService.modifierEcriture(e)
      : await accountingService.creerEcriture(e);
    setData((d) => ({
      ...d,
      ecritures: [...d.ecritures.filter((x) => x.id !== saved.id), saved],
    }));
    return saved;
  };
  const supprimer = async (id) => {
    version.current++;
    setActualisation(false);
    await accountingService.supprimerEcriture(id);
    setData((d) => ({
      ...d,
      ecritures: d.ecritures.filter((e) => e.id !== id),
    }));
  };
  const enregistrerCompte = async (compte) => {
    version.current++;
    setActualisation(false);
    const saved = await accountingService.enregistrerCompte(
      compte,
      data.comptes.some((item) => item.id === compte.id),
    );
    setData((current) => ({
      ...current,
      comptes: [...current.comptes.filter((item) => item.id !== saved.id), saved],
    }));
    return saved;
  };
  const supprimerCompte = async (id) => {
    version.current++;
    setActualisation(false);
    await accountingService.supprimerCompte(id);
    setData((current) => ({
      ...current,
      comptes: current.comptes.filter((item) => item.id !== id),
    }));
  };
  return (
    <C.Provider
      value={{
        ...data,
        chargement,
        actualisation,
        erreur,
        erreurActualisation,
        rafraichir,
        enregistrer,
        supprimer,
        enregistrerCompte,
        supprimerCompte,
      }}
    >
      {children}
    </C.Provider>
  );
}
export const useData = () => {
  const v = useContext(C);
  if (!v) throw new Error("DataProvider manquant");
  return v;
};
