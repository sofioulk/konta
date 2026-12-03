/** @import { Compte, Ecriture, Journal } from "@/types" */

/**
 * @typedef {Object} ErreurValidation
 * @property {string} champ
 * @property {string} message
 */

import { dateValide } from "@/utils/dates";
import { additionnerCentimes } from "@/utils/money";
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
    const aUnDebit = ligne.debitCentimes > 0;
    const aUnCredit = ligne.creditCentimes > 0;
    if (aUnDebit === aUnCredit)
      erreurs.push({
        champ: `lignes.${index}`,
        message: `La ligne ${index + 1} doit contenir soit un débit, soit un crédit positif.`,
      });
    if (
      Number.isSafeInteger(ligne.debitCentimes) &&
      Number.isSafeInteger(debit + ligne.debitCentimes)
    )
      debit = additionnerCentimes(debit, ligne.debitCentimes);
    else debit = NaN;
    if (
      Number.isSafeInteger(ligne.creditCentimes) &&
      Number.isSafeInteger(credit + ligne.creditCentimes)
    )
      credit = additionnerCentimes(credit, ligne.creditCentimes);
    else credit = NaN;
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
export function verifierIntegrite(ecritures, comptes, journaux, fin) {
  const comptesIds = new Set(comptes.map((compte) => compte.id));
  const journauxIds = new Set(journaux.map((journal) => journal.id));
  const anomalies = [];
  for (const ecriture of ecritures) {
    if (ecriture.dateEcriture > fin) continue;
    let debit = 0;
    let credit = 0;
    let invalide =
      !journauxIds.has(ecriture.journalId) || ecriture.lignes.length < 2;
    for (const ligne of ecriture.lignes) {
      const hasDebit = ligne.debitCentimes > 0;
      const hasCredit = ligne.creditCentimes > 0;
      if (
        !comptesIds.has(ligne.compteId) ||
        !Number.isSafeInteger(ligne.debitCentimes) ||
        !Number.isSafeInteger(ligne.creditCentimes) ||
        ligne.debitCentimes < 0 ||
        ligne.creditCentimes < 0 ||
        hasDebit === hasCredit
      ) {
        invalide = true;
        continue;
      }
      debit = additionnerCentimes(debit, ligne.debitCentimes);
      credit = additionnerCentimes(credit, ligne.creditCentimes);
    }
    if (invalide || debit === 0 || debit !== credit)
      anomalies.push(ecriture.reference || ecriture.id);
  }
  return anomalies;
}
