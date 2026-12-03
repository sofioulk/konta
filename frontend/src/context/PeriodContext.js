import { createContext, useContext, useState } from "react";
import { configuration } from "@/services";
import { joursDansMois } from "@/utils/dates";
const C = createContext({
  periode: configuration.periodeInitiale,
  setPeriode: (_v) => {},
  erreurPeriode: "",
  setErreurPeriode: (_v) => {},
});
export function PeriodProvider({ children }) {
  const [periode, updatePeriode] = useState(configuration.periodeInitiale);
  const [erreurPeriode, setErreurPeriode] = useState("");
  const setPeriode = (value) => {
    updatePeriode(value);
    setErreurPeriode("");
  };
  return (
    <C.Provider
      value={{ periode, setPeriode, erreurPeriode, setErreurPeriode }}
    >
      {children}
    </C.Provider>
  );
}
export const usePeriod = () => useContext(C);
export const periodeVersBornes = (p) => ({
  debut: `${p}-01`,
  fin: `${p}-${joursDansMois(p)}`,
});
