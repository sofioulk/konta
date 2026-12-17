import { useMemo } from "react";
import { useData } from "@/context/DataContext";
import { useAuth } from "@/context/AuthContext";
import { usePeriod, periodeVersBornes } from "@/context/PeriodContext";
import { calculerBalance } from "@/domain/balance";
import { calculerTva } from "@/domain/tva";
import { verifierIntegrite } from "@/domain/entryValidation";
import {
  ecrituresValidees,
  historiqueValide,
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
  const historique = historiqueValide(data.ecritures, bornes.fin);
  const entries = ecrituresValidees(historique, bornes)
    .sort(comparerEcrituresComptables(data.journaux));
  let tva = null, erreurTva = null;
  try {
    tva = calculerTva(data.comptes, entries, bornes);
  } catch (error) {
    erreurTva = error.message;
  }
  return {
    historique,
    entries,
    totaux: totaux(entries),
    balance: calculerBalance(data.comptes, historique, bornes, data.journaux, anomalies),
    tva,
    erreurTva,
    activite: activiteJournaux(data.journaux, entries),
    mouvements: mouvementsQuotidiens(entries, periode),
  };
}
export function useRapports() {
  const data = useData(),
    { utilisateur } = useAuth(),
    { periode } = usePeriod();
  const bornes = useMemo(() => periodeVersBornes(periode), [periode]);
  const ready = data.fraicheur === "fresh" && !data.reviewRequired &&
    !data.actualisation && !data.mutationEnCours;
  const calculated = useMemo(() => {
    if (!ready) return null;
    try {
      return { etatRapport: "valid",
        ...calculerRapports(data, bornes, periode, utilisateur?.id) };
    } catch (error) {
      return {
        etatRapport: error instanceof MonetaryLimitError ? "limit" : "invalid",
        erreurRapport: error.message,
      };
    }
  }, [ready, data.comptes, data.journaux, data.ecritures, bornes, periode, utilisateur?.id]);
  if (data.fraicheur !== "fresh" || data.reviewRequired || data.actualisation || data.mutationEnCours)
    return { ...data, periode, bornes,
      etatRapport: data.fraicheur === "loading" || data.actualisation || data.mutationEnCours ? "loading" :
        data.fraicheur === "error" ? "error" : "stale" };
  return { ...data, periode, bornes, ...calculated };
}
