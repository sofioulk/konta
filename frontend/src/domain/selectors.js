export const dansPeriode = (es, p) =>
  es
    .filter((e) => e.dateEcriture >= p.debut && e.dateEcriture <= p.fin)
    .sort(
      (a, b) =>
        a.dateEcriture.localeCompare(b.dateEcriture) ||
        a.reference.localeCompare(b.reference),
    );
export const totaux = (es) =>
  es
    .flatMap((e) => e.lignes)
    .reduce(
      (a, l) => ({
        debitCentimes: additionnerCentimes(a.debitCentimes, l.debitCentimes),
        creditCentimes: additionnerCentimes(a.creditCentimes, l.creditCentimes),
      }),
      { debitCentimes: 0, creditCentimes: 0 },
    );
export const activiteJournaux = (js, es) =>
  js.map((journal) => {
    const entries = es.filter((e) => e.journalId === journal.id);
    return {
      journal,
      nombre: entries.length,
      montantCentimes: totaux(entries).debitCentimes,
    };
  });
export function mouvementsQuotidiens(es, p) {
  let cumul = 0,
    nombre = 0;
  return Array.from(
    {
      length: joursDansMois(p),
    },
    (_, i) => {
      const date = p + "-" + String(i + 1).padStart(2, "0"),
        entries = es.filter((e) => e.dateEcriture === date),
        jourCentimes = totaux(entries).debitCentimes;
      cumul = additionnerCentimes(cumul, jourCentimes);
      nombre += entries.length;
      return { date, jourCentimes, cumulCentimes: cumul, nombre };
    },
  );
}
export const journalColor = (code) =>
  `var(--journal-${["AC", "VE", "BQ", "CA", "OD"].includes(code) ? code : "OD"})`;
export function etatEquilibre(debitCentimes, creditCentimes) {
  const max = Math.max(debitCentimes, creditCentimes, 1);
  return {
    debitCentimes,
    creditCentimes,
    ecartCentimes: Math.abs(debitCentimes - creditCentimes),
    equilibree: debitCentimes > 0 && debitCentimes === creditCentimes,
    vide: debitCentimes === 0 && creditCentimes === 0,
    arcDebit: (debitCentimes / max) * 50,
    arcCredit: (creditCentimes / max) * 50,
  };
}
import { additionnerCentimes } from "@/utils/money";
import { joursDansMois } from "@/utils/dates";
