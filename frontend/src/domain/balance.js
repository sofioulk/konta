/** @import { Compte, Ecriture, Periode } from "@/types" */

/**
 * @typedef {Object} LigneBalance
 * @property {Compte} compte
 * @property {number} soldeInitialCentimes
 * @property {number} mouvementDebitCentimes
 * @property {number} mouvementCreditCentimes
 * @property {number} soldeDebiteurCentimes
 * @property {number} soldeCrediteurCentimes
 */

/**
 * @typedef {Object} Balance
 * @property {LigneBalance[]} lignes
 * @property {number} totalDebitCentimes
 * @property {number} totalCreditCentimes
 * @property {boolean} equilibree
 * @property {string[]} ecrituresDesequilibrees
 */

export function calculerBalance(comptes, ecritures, periode) {
  const lignes = comptes
    .map((compte) => {
      let initial = 0,
        debit = 0,
        credit = 0;
      ecritures.forEach((e) =>
        e.lignes
          .filter((l) => l.compteId === compte.id)
          .forEach((l) => {
            if (e.dateEcriture < periode.debut)
              initial += l.debitCentimes - l.creditCentimes;
            else if (e.dateEcriture <= periode.fin) {
              debit += l.debitCentimes;
              credit += l.creditCentimes;
            }
          }),
      );
      const solde = initial + debit - credit;
      return {
        compte,
        soldeInitialCentimes: initial,
        mouvementDebitCentimes: debit,
        mouvementCreditCentimes: credit,
        soldeDebiteurCentimes: Math.max(0, solde),
        soldeCrediteurCentimes: Math.max(0, -solde),
      };
    })
    .filter(
      (l) =>
        l.soldeInitialCentimes ||
        l.mouvementDebitCentimes ||
        l.mouvementCreditCentimes,
    );
  const totalDebitCentimes = lignes.reduce(
      (s, l) => s + l.mouvementDebitCentimes,
      0,
    ),
    totalCreditCentimes = lignes.reduce(
      (s, l) => s + l.mouvementCreditCentimes,
      0,
    );
  const ecrituresDesequilibrees = ecritures
    .filter((e) => e.dateEcriture <= periode.fin)
    .filter(
      (e) =>
        e.lignes.reduce((s, l) => s + l.debitCentimes - l.creditCentimes, 0) !==
        0,
    )
    .map((e) => e.reference);
  return {
    lignes,
    totalDebitCentimes,
    totalCreditCentimes,
    equilibree:
      totalDebitCentimes === totalCreditCentimes &&
      lignes.reduce(
        (s, l) => s + l.soldeDebiteurCentimes - l.soldeCrediteurCentimes,
        0,
      ) === 0 &&
      ecrituresDesequilibrees.length === 0,
    ecrituresDesequilibrees,
  };
}
