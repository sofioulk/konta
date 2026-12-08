import { createContext, useContext, useEffect, useState } from "react";
import { currentSessionGeneration } from "@/services/api/httpClient";
import { joursDansMois } from "@/utils/dates";
import { useAuth } from "./AuthContext";
const C = createContext(null);
const moisActuel = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit",
}).format(new Date());
export function PeriodProvider({ children }) {
  const { utilisateur } = useAuth();
  const generation = currentSessionGeneration();
  const [periode, updatePeriode] = useState(moisActuel);
  const [erreurPeriode, setErreurPeriode] = useState("");
  useEffect(() => {
    if (!utilisateur) return;
    updatePeriode(moisActuel());
    setErreurPeriode("");
  }, [utilisateur?.id, generation]);
  const setPeriode = (value) => {
    try {
      joursDansMois(value);
    } catch {
      setErreurPeriode("Période invalide (AAAA-MM, de 1900 à 2099).");
      return false;
    }
    updatePeriode(value);
    setErreurPeriode("");
    return true;
  };
  return (
    <C.Provider
      value={{ periode, setPeriode, erreurPeriode, setErreurPeriode }}
    >
      {children}
    </C.Provider>
  );
}
export const usePeriod = () => {
  const value = useContext(C);
  if (!value) throw new Error("PeriodProvider manquant");
  return value;
};
export const periodeVersBornes = (p) => ({
  debut: `${p}-01`,
  fin: `${p}-${joursDansMois(p)}`,
});
