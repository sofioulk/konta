/** @import { CompteSaisie, RecapitulatifTvaSaisie, EcritureSaisie } from "@/types" */
import { ServiceError } from "./errors";
const required = (value, fields) => {
  if (!value || fields.some((field) => value[field] === undefined))
    throw new ServiceError("La saisie comptable est incomplète.", 422);
};

/**
 * Request bodies contain only editable fields. The server owns record IDs,
 * line IDs, the acting user and the amounts of frozen TVA snapshots.
 * @typedef {Pick<CompteSaisie, "numeroCompte" | "libelleCompte">} CompteRequest
 * @typedef {Pick<EcritureSaisie, "dateEcriture" | "referencePiece" | "datePiece" | "libelleEcriture" | "journalId"> & {lignes: Array<{compteId: string, debitCentimes: number, creditCentimes: number}>}} EcritureRequest
 * @typedef {RecapitulatifTvaSaisie} RecapitulatifTvaRequest
 */

/** @param {CompteSaisie} compte @returns {CompteRequest} */
export const compteMutation = (compte) => {
  required(compte, ["numeroCompte", "libelleCompte"]);
  return {
    numeroCompte: compte.numeroCompte,
    libelleCompte: compte.libelleCompte,
  };
};

/** @param {EcritureSaisie} ecriture @returns {EcritureRequest} */
export const ecritureMutation = (ecriture) => {
  required(ecriture, ["journalId", "dateEcriture", "libelleEcriture", "referencePiece", "datePiece", "lignes"]);
  if (!Array.isArray(ecriture.lignes)) throw new ServiceError("Les lignes sont requises.", 422);
  return {
    dateEcriture: ecriture.dateEcriture,
    referencePiece: ecriture.referencePiece,
    datePiece: ecriture.datePiece,
    libelleEcriture: ecriture.libelleEcriture,
    journalId: ecriture.journalId,
    lignes: ecriture.lignes.map((ligne) => {
      required(ligne, ["compteId", "debitCentimes", "creditCentimes"]);
      return {
        compteId: ligne.compteId,
        debitCentimes: ligne.debitCentimes,
        creditCentimes: ligne.creditCentimes,
      };
    }),
  };
};

/** Only metadata may change on a linked reversal draft. */
export const metadataMutation = (entry, requireJournal = false) => {
  required(entry, ["dateEcriture", "libelleEcriture", ...(requireJournal ? ["journalId"] : [])]);
  return {
    ...(entry.journalId !== undefined ? { journalId: entry.journalId } : {}),
    dateEcriture: entry.dateEcriture,
    libelleEcriture: entry.libelleEcriture,
    ...(entry.referencePiece !== undefined ? { referencePiece: entry.referencePiece } : {}),
    ...(entry.datePiece !== undefined ? { datePiece: entry.datePiece } : {}),
  };
};

/** @param {RecapitulatifTvaSaisie} recapitulatif @returns {RecapitulatifTvaRequest} */
export const recapitulatifTvaMutation = (recapitulatif) => {
  required(recapitulatif, ["periodeDebut", "periodeFin", "tvaFactureeAttendueCentimes", "tvaRecuperableAttendueCentimes"]);
  return ({
  periodeDebut: recapitulatif.periodeDebut,
  periodeFin: recapitulatif.periodeFin,
  tvaFactureeAttendueCentimes: recapitulatif.tvaFactureeAttendueCentimes,
  tvaRecuperableAttendueCentimes: recapitulatif.tvaRecuperableAttendueCentimes,
  });
};
