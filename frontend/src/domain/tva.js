/** @import { Compte, Ecriture, Periode } from "@/types" */
import { additionnerCentimes } from "@/utils/money";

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
  const calc = (compteId) =>
    ecritures
      .filter(
        (e) => e.dateEcriture >= periode.debut && e.dateEcriture <= periode.fin,
      )
      .flatMap((e) => e.lignes)
      .filter((l) => l.compteId === compteId)
      .reduce(
        (s, l) => additionnerCentimes(s, l.debitCentimes - l.creditCentimes),
        0,
      );
  const tvaCollecteeCentimes = -calc(compteCollecte.id),
    tvaDeductibleCentimes = calc(compteDeductible.id),
    montantNetCentimes = additionnerCentimes(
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
