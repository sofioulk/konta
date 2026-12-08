/** @import { Compte, Ecriture, Journal } from "@/types" */

/**
 * @typedef {Object} ErreurValidation
 * @property {string} champ
 * @property {string} message
 */

import { dateValide } from "@/utils/dates";
import { additionnerCentimes, parseMoneyInput } from "@/utils/money";
import { typePourNumero } from "./selectors";
export const changerMontant = (ligne, cote, valeur) => ({
  ...ligne,
  [cote]: valeur,
  ...(parseMoneyInput(valeur) > 0 ? { [cote === "debit" ? "credit" : "debit"]: "" } : {}),
});
export function validerEcriture(ecriture, comptes, journaux) {
  const erreurs = [];
  if (!dateValide(ecriture.dateEcriture))
    erreurs.push({
      champ: "dateEcriture",
      message: "La date de l’écriture est invalide.",
    });
  if (ecriture.datePiece != null && !dateValide(ecriture.datePiece))
    erreurs.push({ champ: "datePiece", message: "La date de pièce est invalide." });
  if (ecriture.referencePiece != null &&
      (typeof ecriture.referencePiece !== "string" || !ecriture.referencePiece.trim() || ecriture.referencePiece.length > 255))
    erreurs.push({ champ: "referencePiece", message: "La référence de pièce est invalide (255 caractères maximum)." });
  if (typeof ecriture.libelleEcriture !== "string" || !ecriture.libelleEcriture.trim() || ecriture.libelleEcriture.length > 255)
    erreurs.push({
      champ: "libelleEcriture",
      message: "Le libellé est requis.",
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
  const accounts = new Set();
  ecriture.lignes.forEach((ligne, index) => {
    if (!comptes.some((x) => x.id === ligne.compteId))
      erreurs.push({
        champ: `lignes.${index}.compteId`,
        message: `Le compte de la ligne ${index + 1} est invalide.`,
      });
    else accounts.add(ligne.compteId);
    if (
      ![ligne.debitCentimes, ligne.creditCentimes].every(Number.isSafeInteger) ||
      ligne.debitCentimes < 0 ||
      ligne.creditCentimes < 0
    )
      erreurs.push({
        champ: `lignes.${index}`,
        message: `Les montants de la ligne ${index + 1} doivent être des centimes entiers positifs.`,
      });
    if (!Number.isSafeInteger(ligne.debitCentimes) || !Number.isSafeInteger(ligne.creditCentimes) ||
        ligne.debitCentimes < 0 || ligne.creditCentimes < 0) return;
    const aUnDebit = ligne.debitCentimes > 0;
    const aUnCredit = ligne.creditCentimes > 0;
    if (aUnDebit === aUnCredit)
      erreurs.push({
        champ: `lignes.${index}`,
        message: `La ligne ${index + 1} doit contenir soit un débit, soit un crédit positif.`,
      });
    debit += ligne.debitCentimes;
    credit += ligne.creditCentimes;
  });
  if (accounts.size < 2)
    erreurs.push({ champ: "lignes", message: "Deux comptes distincts sont requis." });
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
export function verifierIntegrite(ecritures, comptes, journaux, fin, utilisateurId) {
  const anomalies = [];
  const numeros = new Set();
  let debitHistorique = 0;
  let creditHistorique = 0;
  const comptesInvalides = new Set(comptes
    .filter((compte) => typePourNumero(compte.numeroCompte) !== compte.typeCompte)
    .map((compte) => compte.id));
  anomalies.push(...[...comptesInvalides].map((id) => `compte ${id}`));
  for (const ecriture of ecritures) {
    if (ecriture.validatedAt === null) continue;
    if (!dateValide(ecriture.dateEcriture)) {
      anomalies.push(ecriture.numeroEcriture || ecriture.id);
      continue;
    }
    if (ecriture.dateEcriture > fin) continue;
    const numero = `${ecriture.journalId}:${ecriture.numeroEcriture}`;
    const ordres = ecriture.lignes.map((ligne) => ligne.ordre);
    const invalide = validerEcriture(ecriture, comptes, journaux).length > 0 ||
      !ecriture.referencePiece || !ecriture.datePiece ||
      !Number.isSafeInteger(ecriture.numeroEcriture) || ecriture.numeroEcriture < 1 ||
      typeof ecriture.validatedAt !== "string" ||
      !Number.isFinite(Date.parse(ecriture.validatedAt)) ||
      (utilisateurId !== undefined && ecriture.utilisateurId !== utilisateurId) ||
      numeros.has(numero) ||
      ordres.some((ordre) => !Number.isSafeInteger(ordre) || ordre < 1 || ordre > ordres.length) ||
      new Set(ordres).size !== ordres.length ||
      ecriture.lignes.some((ligne) => comptesInvalides.has(ligne.compteId));
    if (invalide) {
      anomalies.push(ecriture.numeroEcriture || ecriture.id);
      continue;
    }
    numeros.add(numero);
    for (const ligne of ecriture.lignes) {
      debitHistorique = additionnerCentimes(debitHistorique, ligne.debitCentimes);
      creditHistorique = additionnerCentimes(creditHistorique, ligne.creditCentimes);
    }
  }
  return anomalies;
}
