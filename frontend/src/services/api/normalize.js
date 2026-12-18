import { dateValide } from "@/utils/dates";
import { ServiceError } from "@/services/errors";
import { typesCompte } from "@/domain/selectors";

const invalid = (path) =>
  new ServiceError("Les données reçues n’ont pas pu être vérifiées.", 502, undefined, { path });

const record = (value, path) => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid(path);
  return value;
};

export const id = (value, path) => {
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value) &&
      (value.length < 19 || (value.length === 19 && value <= "9223372036854775807"))) return value;
  throw invalid(path);
};

const text = (value, path) => {
  if (typeof value !== "string" || !value.trim()) throw invalid(path);
  return value.trim();
};

const date = (value, path) => {
  if (typeof value !== "string" || !dateValide(value)) throw invalid(path);
  return value;
};
const nullable = (value, path, check) =>
  value === null ? null : check(value, path);
const timestamp = (value, path) => {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) ||
      !dateValide(value.slice(0, 10)) ||
      !Number.isFinite(Date.parse(value))) throw invalid(path);
  return value;
};
const positive = (value, path) => {
  if (!Number.isSafeInteger(value) || value < 1) throw invalid(path);
  return value;
};

const signedCents = (value, path) => {
  if (!Number.isSafeInteger(value)) throw invalid(path);
  return value;
};

const cents = (value, path) => {
  if (value < 0) throw invalid(path);
  return signedCents(value, path);
};

export function normaliserUtilisateur(value) {
  const user = record(value, "utilisateur");
  return {
    id: id(user.id, "utilisateur.id"),
    nom: text(user.nom, "utilisateur.nom"),
    email: text(user.email, "utilisateur.email"),
    nomEntreprise: nullable(user.nomEntreprise, "utilisateur.nomEntreprise", text),
  };
}

export function normaliserCompte(value) {
  const account = record(value, "compte");
  const result = {
    id: id(account.id, "compte.id"),
    numeroCompte: text(account.numeroCompte, "compte.numeroCompte"),
    libelleCompte: text(account.libelleCompte, "compte.libelleCompte"),
    typeCompte: text(account.typeCompte, "compte.typeCompte"),
  };
  if (!typesCompte.includes(result.typeCompte)) throw invalid("compte.typeCompte");
  return result;
}

export function normaliserJournal(value) {
  const journal = record(value, "journal");
  return {
    id: id(journal.id, "journal.id"),
    codeJournal: text(journal.codeJournal, "journal.codeJournal"),
    libelleJournal: text(journal.libelleJournal, "journal.libelleJournal"),
    typeJournal: text(journal.typeJournal, "journal.typeJournal"),
  };
}

const normaliserLigne = (value, index) => {
  const path = `ecriture.lignes.${index}`;
  const line = record(value, path);
  const ordre = line.ordre;
  if (!Number.isSafeInteger(ordre) || ordre < 1) throw invalid(`${path}.ordre`);
  return {
    id: id(line.id, `${path}.id`),
    compteId: id(line.compteId, `${path}.compteId`),
    debitCentimes: cents(line.debitCentimes, `${path}.debitCentimes`),
    creditCentimes: cents(line.creditCentimes, `${path}.creditCentimes`),
    ordre,
  };
};

export function normaliserEcriture(value) {
  const entry = record(value, "ecriture");
  if (!Array.isArray(entry.lignes) || entry.lignes.length < 2)
    throw invalid("ecriture.lignes");
  const result = {
    id: id(entry.id, "ecriture.id"),
    utilisateurId: id(entry.utilisateurId, "ecriture.utilisateurId"),
    journalId: id(entry.journalId, "ecriture.journalId"),
    dateEcriture: date(entry.dateEcriture, "ecriture.dateEcriture"),
    libelleEcriture: text(entry.libelleEcriture, "ecriture.libelleEcriture"),
    referencePiece: nullable(entry.referencePiece, "ecriture.referencePiece", text),
    datePiece: nullable(entry.datePiece, "ecriture.datePiece", date),
    numeroEcriture: nullable(entry.numeroEcriture, "ecriture.numeroEcriture", positive),
    validatedAt: nullable(entry.validatedAt, "ecriture.validatedAt", timestamp),
    createdAt: nullable(entry.createdAt, "ecriture.createdAt", timestamp),
    updatedAt: nullable(entry.updatedAt, "ecriture.updatedAt", timestamp),
    contrepassationDeId: nullable(entry.contrepassationDeId, "ecriture.contrepassationDeId", id),
    revision: text(entry.revision, "ecriture.revision"),
    lignes: entry.lignes.map(normaliserLigne),
  };
  if ((result.validatedAt === null) !== (result.numeroEcriture === null) ||
      (result.validatedAt !== null &&
        (result.referencePiece === null || result.datePiece === null)))
    throw invalid("ecriture.validation");
  if (new Set(result.lignes.map((line) => line.id)).size !== result.lignes.length ||
      new Set(result.lignes.map((line) => line.ordre)).size !== result.lignes.length ||
      result.lignes.some((line) => line.ordre > result.lignes.length) ||
      result.contrepassationDeId === result.id)
    throw invalid("ecriture.lignes ou contrepassation");
  return result;
}

export function normaliserRecapitulatifTva(value) {
  const recapitulatif = record(value, "recapitulatifTva");
  const result = {
    id: id(recapitulatif.id, "recapitulatifTva.id"),
    utilisateurId: id(recapitulatif.utilisateurId, "recapitulatifTva.utilisateurId"),
    periodeDebut: date(recapitulatif.periodeDebut, "recapitulatifTva.periodeDebut"),
    periodeFin: date(recapitulatif.periodeFin, "recapitulatifTva.periodeFin"),
    tvaCollecteeCentimes: signedCents(recapitulatif.tvaCollecteeCentimes, "recapitulatifTva.tvaCollecteeCentimes"),
    tvaDeductibleCentimes: signedCents(recapitulatif.tvaDeductibleCentimes, "recapitulatifTva.tvaDeductibleCentimes"),
    montantNetCentimes: signedCents(recapitulatif.montantNetCentimes, "recapitulatifTva.montantNetCentimes"),
    dateGeneration: timestamp(recapitulatif.dateGeneration, "recapitulatifTva.dateGeneration"),
  };
  if (result.periodeDebut > result.periodeFin ||
      BigInt(result.tvaCollecteeCentimes) - BigInt(result.tvaDeductibleCentimes) !==
        BigInt(result.montantNetCentimes))
    throw invalid("recapitulatifTva.montantNetCentimes");
  return result;
}
