import { useData } from "@/context/DataContext";
import { usePeriod, periodeVersBornes } from "@/context/PeriodContext";
import { calculerBalance } from "@/domain/balance";
import { calculerTva } from "@/domain/tva";
import {
  dansPeriode,
  activiteJournaux,
  mouvementsQuotidiens,
  totaux,
} from "@/domain/selectors";
export function useRapports() {
  const data = useData(),
    { periode } = usePeriod(),
    bornes = periodeVersBornes(periode),
    entries = dansPeriode(data.ecritures, bornes);
  return {
    ...data,
    periode,
    bornes,
    entries,
    totaux: totaux(entries),
    balance: calculerBalance(data.comptes, data.ecritures, bornes),
    tva: calculerTva(data.comptes, data.ecritures, bornes),
    activite: activiteJournaux(data.journaux, entries),
    mouvements: mouvementsQuotidiens(entries, periode),
  };
}
