/** @import { Compte, Ecriture, Journal } from "@/types" */

/**
 * @typedef {Object} ErreurValidation
 * @property {string} champ
 * @property {string} message
 */

import { dateValide } from "@/utils/dates";
export function validerEcriture(ecriture, existantes, comptes, journaux) {
  const erreurs = [];
  if (!dateValide(ecriture.dateEcriture))
    erreurs.push({
      champ: "dateEcriture",
      message: "La date de l’écriture est invalide.",
    });
  if (!ecriture.reference.trim())
    erreurs.push({ champ: "reference", message: "La référence est requise." });
  if (!ecriture.libelleEcriture.trim())
    erreurs.push({
      champ: "libelleEcriture",
      message: "Le libellé est requis.",
    });
  if (
    existantes.some(
      (x) =>
        x.id !== ecriture.id &&
        x.reference.trim().toLowerCase() ===
          ecriture.reference.trim().toLowerCase(),
    )
  )
    erreurs.push({
      champ: "reference",
      message: "Cette référence existe déjà.",
    });
  if (!journaux.some((x) => x.id === ecriture.journalId))
    erreurs.push({
      champ: "journalId",
      message: "Le journal sélectionné n’existe pas.",
    });
  if (ecriture.lignes.length < 2)
    erreurs.push({
      champ: "lignes",
      message: "Une écriture doit comporter au moins 2 lignes.",
    });
  let debit = 0,
    credit = 0;
  ecriture.lignes.forEach((ligne, index) => {
    if (!comptes.some((x) => x.id === ligne.compteId))
      erreurs.push({
        champ: `lignes.${index}.compteId`,
        message: `Le compte de la ligne ${index + 1} est invalide.`,
      });
    if (
      ![ligne.debitCentimes, ligne.creditCentimes].every(
        Number.isSafeInteger,
      ) ||
      ligne.debitCentimes < 0 ||
      ligne.creditCentimes < 0
    )
      erreurs.push({
        champ: `lignes.${index}`,
        message: `Les montants de la ligne ${index + 1} doivent être des centimes entiers positifs.`,
      });
    if (ligne.debitCentimes > 0 === ligne.creditCentimes > 0)
      erreurs.push({
        champ: `lignes.${index}`,
        message: `La ligne ${index + 1} doit contenir soit un débit, soit un crédit positif.`,
      });
    debit += ligne.debitCentimes;
    credit += ligne.creditCentimes;
  });
  if (
    !Number.isSafeInteger(debit) ||
    !Number.isSafeInteger(credit) ||
    debit === 0 ||
    debit !== credit
  )
    erreurs.push({
      champ: "equilibre",
      message:
        "Le total débit doit être égal au total crédit et supérieur à zéro.",
    });
  return erreurs;
}
