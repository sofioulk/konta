/** @import { Compte, Ecriture, Periode } from "@/types" */
import { additionnerCentimes } from "@/utils/money";
import { ecrituresValidees } from "./selectors";

/**
 * @typedef {Object} ResumeTva
 * @property {number} tvaCollecteeCentimes
 * @property {number} tvaDeductibleCentimes
 * @property {number} montantNetCentimes
 * @property {number} aPayerCentimes
 * @property {number} creditCentimes
 */

export function calculerTva(comptes, ecritures, periode) {
  const compteCollecte = comptes.find(
    (compte) => compte.numeroCompte === "4455",
  );
  const compteDeductible = comptes.find(
    (compte) => compte.numeroCompte === "3455",
  );
  if (!compteCollecte || !compteDeductible)
    throw new Error("Comptes TVA 4455 et 3455 requis.");
  const familles = new Map(comptes.map((compte) => [compte.id,
    /^4455[0-9]{0,6}$/.test(compte.numeroCompte) ? "collectee" :
      /^3455[0-9]{0,6}$/.test(compte.numeroCompte) ? "deductible" : null]));
  let tvaCollecteeCentimes = 0, tvaDeductibleCentimes = 0;
  for (const ecriture of ecrituresValidees(ecritures, periode)) {
    for (const ligne of ecriture.lignes) {
      if (familles.get(ligne.compteId) === "collectee")
        tvaCollecteeCentimes = additionnerCentimes(tvaCollecteeCentimes,
          ligne.creditCentimes - ligne.debitCentimes);
      else if (familles.get(ligne.compteId) === "deductible")
        tvaDeductibleCentimes = additionnerCentimes(tvaDeductibleCentimes,
          ligne.debitCentimes - ligne.creditCentimes);
    }
  }
  const montantNetCentimes = additionnerCentimes(
      tvaCollecteeCentimes,
      -tvaDeductibleCentimes,
    );
  return {
    tvaCollecteeCentimes,
    tvaDeductibleCentimes,
    montantNetCentimes,
    aPayerCentimes: Math.max(0, montantNetCentimes),
    creditCentimes: Math.max(0, -montantNetCentimes),
  };
}
