/** @import { Compte, Ecriture, Periode } from "@/types" */
import { additionnerCentimes } from "@/utils/money";
import { verifierIntegrite } from "./entryValidation";
import { historiqueValide } from "./selectors";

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

export function calculerBalance(comptes, ecritures, periode, journaux, anomalies) {
  const validees = historiqueValide(ecritures, periode.fin);
  const lignes = comptes
    .map((compte) => {
      let initial = 0;
      let debit = 0;
      let credit = 0;
      for (const ecriture of validees) {
        for (const ligne of ecriture.lignes) {
          if (ligne.compteId !== compte.id) continue;
          if (ecriture.dateEcriture < periode.debut) {
            initial = additionnerCentimes(
              initial,
              ligne.debitCentimes - ligne.creditCentimes,
            );
          } else if (ecriture.dateEcriture <= periode.fin) {
            debit = additionnerCentimes(debit, ligne.debitCentimes);
            credit = additionnerCentimes(credit, ligne.creditCentimes);
          }
        }
      }
      const solde = additionnerCentimes(
        additionnerCentimes(initial, debit),
        -credit,
      );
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
    (total, ligne) => additionnerCentimes(total, ligne.mouvementDebitCentimes),
    0,
  );
  const totalCreditCentimes = lignes.reduce(
    (total, ligne) => additionnerCentimes(total, ligne.mouvementCreditCentimes),
    0,
  );
  const ecrituresDesequilibrees = anomalies ?? verifierIntegrite(
    validees,
    comptes,
    journaux,
    periode.fin,
  );
  return {
    lignes,
    totalDebitCentimes,
    totalCreditCentimes,
    equilibree:
      totalDebitCentimes === totalCreditCentimes &&
      lignes.reduce(
        (total, ligne) =>
          additionnerCentimes(
            total,
            ligne.soldeDebiteurCentimes - ligne.soldeCrediteurCentimes,
          ),
        0,
      ) === 0 &&
      ecrituresDesequilibrees.length === 0,
    ecrituresDesequilibrees,
  };
}
