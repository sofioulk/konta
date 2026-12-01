import { createContext, useContext, useState } from "react";
import { configuration } from "@/services";
const C = createContext({
  periode: configuration.periodeInitiale,
  setPeriode: (_v) => {},
});
export function PeriodProvider({ children }) {
  const [periode, setPeriode] = useState(configuration.periodeInitiale);
  return <C.Provider value={{ periode, setPeriode }}>{children}</C.Provider>;
}
export const usePeriod = () => useContext(C);
export const periodeVersBornes = (p) => ({
  debut: `${p}-01`,
  fin: `${p}-${new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0).getDate()}`,
});
