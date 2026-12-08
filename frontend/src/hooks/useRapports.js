import { useData } from "@/context/DataContext";
import { useAuth } from "@/context/AuthContext";
import { usePeriod, periodeVersBornes } from "@/context/PeriodContext";
import { calculerBalance } from "@/domain/balance";
import { calculerTva } from "@/domain/tva";
import { verifierIntegrite } from "@/domain/entryValidation";
import {
  ecrituresValidees,
  comparerEcrituresComptables,
  activiteJournaux,
  mouvementsQuotidiens,
  totaux,
} from "@/domain/selectors";
import { MonetaryLimitError } from "@/utils/money";

export function calculerRapports(data, bornes, periode, utilisateurId) {
  const anomalies = verifierIntegrite(data.ecritures, data.comptes, data.journaux,
    bornes.fin, utilisateurId);
  if (anomalies.length)
    throw new Error(`Écritures comptables invalides : ${anomalies.join(", ")}.`);
  const entries = ecrituresValidees(data.ecritures, bornes)
    .sort(comparerEcrituresComptables(data.journaux));
  return {
    entries,
    totaux: totaux(entries),
    balance: calculerBalance(data.comptes, data.ecritures, bornes, data.journaux, []),
    tva: calculerTva(data.comptes, data.ecritures, bornes),
    activite: activiteJournaux(data.journaux, entries),
    mouvements: mouvementsQuotidiens(entries, periode),
  };
}
export function useRapports() {
  const data = useData(),
    { utilisateur } = useAuth(),
    { periode } = usePeriod(),
    bornes = periodeVersBornes(periode);
  if (data.fraicheur !== "fresh" || data.reviewRequired)
    return { ...data, periode, bornes,
      etatRapport: data.fraicheur === "loading" ? "loading" :
        data.fraicheur === "error" ? "error" : "stale" };
  try {
    return { ...data, periode, bornes, etatRapport: "valid",
      ...calculerRapports(data, bornes, periode, utilisateur?.id) };
  } catch (error) {
    return { ...data, periode, bornes,
      etatRapport: error instanceof MonetaryLimitError ? "limit" : "invalid",
      erreurRapport: error.message };
  }
}
