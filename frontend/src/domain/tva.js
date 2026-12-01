/** @import { Compte, Ecriture, Periode } from "@/types" */

/**
 * @typedef {Object} ResumeTva
 * @property {number} tvaCollecteeCentimes
 * @property {number} tvaDeductibleCentimes
 * @property {number} montantNetCentimes
 * @property {number} aPayerCentimes
 * @property {number} creditCentimes
 */

export function calculerTva(comptes, ecritures, periode) {
  const id = (numero) => comptes.find((c) => c.numeroCompte === numero)?.id;
  const calc = (numero) =>
    ecritures
      .filter(
        (e) => e.dateEcriture >= periode.debut && e.dateEcriture <= periode.fin,
      )
      .flatMap((e) => e.lignes)
      .filter((l) => l.compteId === id(numero))
      .reduce((s, l) => s + l.debitCentimes - l.creditCentimes, 0);
  const tvaCollecteeCentimes = -calc("4455"),
    tvaDeductibleCentimes = calc("3455"),
    montantNetCentimes = tvaCollecteeCentimes - tvaDeductibleCentimes;
  return {
    tvaCollecteeCentimes,
    tvaDeductibleCentimes,
    montantNetCentimes,
    aPayerCentimes: Math.max(0, montantNetCentimes),
    creditCentimes: Math.max(0, -montantNetCentimes),
  };
}
