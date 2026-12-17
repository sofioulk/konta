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
  const totauxParCompte = new Map(comptes.map((compte) => [compte.id, {
    initial: 0, debit: 0, credit: 0,
  }]));
  for (const ecriture of validees) {
    for (const ligne of ecriture.lignes) {
      const compte = totauxParCompte.get(ligne.compteId);
      if (!compte) continue;
      if (ecriture.dateEcriture < periode.debut) {
        compte.initial = additionnerCentimes(compte.initial,
          ligne.debitCentimes - ligne.creditCentimes);
      } else {
        compte.debit = additionnerCentimes(compte.debit, ligne.debitCentimes);
        compte.credit = additionnerCentimes(compte.credit, ligne.creditCentimes);
      }
    }
  }
  const lignes = comptes
    .map((compte) => {
      const { initial, debit, credit } = totauxParCompte.get(compte.id);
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
    });
  const totalDebitCentimes = lignes.reduce(
    (total, ligne) => additionnerCentimes(total, ligne.mouvementDebitCentimes),
    0,
  );
  const totalCreditCentimes = lignes.reduce(
    (total, ligne) => additionnerCentimes(total, ligne.mouvementCreditCentimes),
    0,
  );
  const ecrituresDesequilibrees = anomalies ?? verifierIntegrite(
    ecritures,
    comptes,
    journaux,
    periode.fin,
  );
  return {
    lignes,
    totalDebitCentimes,
    totalCreditCentimes,
    equilibree:
      lignes.reduce((total, ligne) => additionnerCentimes(total, ligne.soldeInitialCentimes), 0) === 0 &&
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
