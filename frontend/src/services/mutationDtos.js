/** @import { CompteSaisie, DeclarationTvaSaisie, EcritureSaisie } from "@/types" */

/**
 * Request bodies contain only editable fields. The server owns record IDs,
 * line IDs, the acting user and the amounts of frozen TVA snapshots.
 * @typedef {Pick<CompteSaisie, "numeroCompte" | "libelleCompte" | "typeCompte">} CompteRequest
 * @typedef {Pick<EcritureSaisie, "dateEcriture" | "reference" | "libelleEcriture" | "journalId"> & {lignes: Array<{compteId: string, debitCentimes: number, creditCentimes: number, ordre: number}>}} EcritureRequest
 * @typedef {DeclarationTvaSaisie} DeclarationTvaRequest
 */

/** @param {CompteSaisie} compte @returns {CompteRequest} */
export const compteMutation = (compte) => ({
  numeroCompte: compte.numeroCompte,
  libelleCompte: compte.libelleCompte,
  typeCompte: compte.typeCompte,
});

/** @param {EcritureSaisie} ecriture @returns {EcritureRequest} */
export const ecritureMutation = (ecriture) => ({
  dateEcriture: ecriture.dateEcriture,
  reference: ecriture.reference,
  libelleEcriture: ecriture.libelleEcriture,
  journalId: ecriture.journalId,
  lignes: ecriture.lignes.map((ligne, index) => ({
    compteId: ligne.compteId,
    debitCentimes: ligne.debitCentimes,
    creditCentimes: ligne.creditCentimes,
    ordre: index + 1,
  })),
});

/** @param {DeclarationTvaSaisie} declaration @returns {DeclarationTvaRequest} */
export const declarationTvaMutation = (declaration) => ({
  periodeDebut: declaration.periodeDebut,
  periodeFin: declaration.periodeFin,
});
