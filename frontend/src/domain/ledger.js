/** @import { Compte, Ecriture, Periode } from "@/types" */
import { additionnerCentimes } from "@/utils/money";
import { comparerEcritures, comparerEcrituresComptables, historiqueValide } from "./selectors";

/**
 * @typedef {Object} LigneGrandLivre
 * @property {string} id
 * @property {Ecriture} ecriture
 * @property {number} debitCentimes
 * @property {number} creditCentimes
 * @property {number} soldeCentimes
 */

/**
 * @typedef {Object} GrandLivreCompte
 * @property {Compte} compte
 * @property {number} soldeOuvertureCentimes
 * @property {LigneGrandLivre[]} lignes
 * @property {number} totalDebitCentimes
 * @property {number} totalCreditCentimes
 * @property {number} soldeClotureCentimes
 */

export function calculerGrandLivre(compte, ecritures, periode, journaux) {
  const validees = historiqueValide(ecritures, periode.fin);
  const soldeOuvertureCentimes = validees
    .filter((e) => e.dateEcriture < periode.debut)
    .flatMap((e) => e.lignes)
    .filter((l) => l.compteId === compte.id)
    .reduce(
      (s, l) => additionnerCentimes(s, l.debitCentimes - l.creditCentimes),
      0,
    );
  let solde = soldeOuvertureCentimes;
  let totalDebitCentimes = 0, totalCreditCentimes = 0;
  const lignes = [];
  const ecrituresPeriode = validees
    .filter(
      (e) => e.dateEcriture >= periode.debut && e.dateEcriture <= periode.fin,
    )
    .sort(journaux ? comparerEcrituresComptables(journaux) : comparerEcritures);
  for (const ecriture of ecrituresPeriode) {
    for (const ligne of [...ecriture.lignes].sort(
      (a, b) => a.ordre - b.ordre,
    )) {
      if (ligne.compteId !== compte.id) continue;
      totalDebitCentimes = additionnerCentimes(totalDebitCentimes, ligne.debitCentimes);
      totalCreditCentimes = additionnerCentimes(totalCreditCentimes, ligne.creditCentimes);
      solde = additionnerCentimes(
        solde,
        ligne.debitCentimes - ligne.creditCentimes,
      );
      lignes.push({
        id: ligne.id,
        ecriture,
        debitCentimes: ligne.debitCentimes,
        creditCentimes: ligne.creditCentimes,
        soldeCentimes: solde,
      });
    }
  }
  return {
    compte,
    soldeOuvertureCentimes,
    lignes,
    totalDebitCentimes,
    totalCreditCentimes,
    soldeClotureCentimes: solde,
  };
}
