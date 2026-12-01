import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
  const { utilisateur } = useAuth(),
    [data, setData] = useState({
      comptes: [],
      journaux: [],
      ecritures: [],
    }),
    [chargement, setChargement] = useState(true),
    [erreur, setErreur] = useState(null);
  const rafraichir = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const [comptes, journaux, ecritures] = await Promise.all([
        accountingService.listerComptes(),
        accountingService.listerJournaux(),
        accountingService.listerEcritures(),
      ]);
      setData({ comptes, journaux, ecritures });
    } catch (e) {
      setErreur(traduireErreur(e).message);
      throw e;
    } finally {
      setChargement(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    if (!utilisateur) return;
    Promise.all([
      accountingService.listerComptes(),
      accountingService.listerJournaux(),
      accountingService.listerEcritures(),
    ])
      .then(([comptes, journaux, ecritures]) => {
        if (active) {
          setData({ comptes, journaux, ecritures });
          setErreur(null);
        }
      })
      .catch((e) => {
        if (active) setErreur(traduireErreur(e).message);
      })
      .finally(() => {
        if (active) setChargement(false);
      });
    return () => {
      active = false;
    };
  }, [utilisateur]);
  const enregistrer = async (e) => {
    const saved = data.ecritures.some((x) => x.id === e.id)
      ? await accountingService.modifierEcriture(e)
      : await accountingService.creerEcriture(e);
    setData((d) => ({
      ...d,
      ecritures: [...d.ecritures.filter((x) => x.id !== saved.id), saved],
    }));
  };
  const supprimer = async (id) => {
    await accountingService.supprimerEcriture(id);
    setData((d) => ({
      ...d,
      ecritures: d.ecritures.filter((e) => e.id !== id),
    }));
  };
  return (
    <C.Provider
      value={{
        ...data,
        chargement,
        erreur,
        rafraichir,
        enregistrer,
        supprimer,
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
