/** @import { Compte, Ecriture, Periode } from "@/types" */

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
 * @property {number} soldeClotureCentimes
 */

export function calculerGrandLivre(compte, ecritures, periode) {
  const soldeOuvertureCentimes = ecritures
    .filter((e) => e.dateEcriture < periode.debut)
    .flatMap((e) => e.lignes)
    .filter((l) => l.compteId === compte.id)
    .reduce((s, l) => s + l.debitCentimes - l.creditCentimes, 0);
  let solde = soldeOuvertureCentimes;
  const lignes = ecritures
    .filter(
      (e) => e.dateEcriture >= periode.debut && e.dateEcriture <= periode.fin,
    )
    .sort(
      (a, b) =>
        a.dateEcriture.localeCompare(b.dateEcriture) ||
        a.reference.localeCompare(b.reference),
    )
    .flatMap((ecriture) =>
      [...ecriture.lignes]
        .sort((a, b) => a.ordre - b.ordre)
        .filter((l) => l.compteId === compte.id)
        .map((l) => {
          solde += l.debitCentimes - l.creditCentimes;
          return {
            id: l.id,
            ecriture,
            debitCentimes: l.debitCentimes,
            creditCentimes: l.creditCentimes,
            soldeCentimes: solde,
          };
        }),
    );
  return {
    compte,
    soldeOuvertureCentimes,
    lignes,
    soldeClotureCentimes: solde,
  };
}
