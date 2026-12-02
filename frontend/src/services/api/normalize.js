import { dateValide } from "@/utils/dates";
import { ServiceError } from "@/services/errors";

const invalid = (path) =>
  new ServiceError(`Réponse API invalide : ${path}.`, 502);

const record = (value, path) => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid(path);
  return value;
};

const field = (value, ...names) => {
  for (const name of names) if (value[name] != null) return value[name];
  return undefined;
};

const id = (value, path) => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Number.isSafeInteger(value) && value >= 0) return String(value);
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

const typesCompte = new Set([
  "Actif",
  "Passif",
  "Charges",
  "Produits",
  "Trésorerie",
  "Capitaux",
]);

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
    nom: text(field(user, "nom", "name"), "utilisateur.nom"),
    email: text(user.email, "utilisateur.email"),
  };
}

export function normaliserCompte(value) {
  const account = record(value, "compte");
  const result = {
    id: id(account.id, "compte.id"),
    numeroCompte: text(
      field(account, "numeroCompte", "numero_compte"),
      "compte.numeroCompte",
    ),
    libelleCompte: text(
      field(account, "libelleCompte", "libelle_compte"),
      "compte.libelleCompte",
    ),
    typeCompte: text(
      field(account, "typeCompte", "type_compte"),
      "compte.typeCompte",
    ),
  };
  if (!typesCompte.has(result.typeCompte)) throw invalid("compte.typeCompte");
  return result;
}

export function normaliserJournal(value) {
  const journal = record(value, "journal");
  return {
    id: id(journal.id, "journal.id"),
    codeJournal: text(
      field(journal, "codeJournal", "code_journal"),
      "journal.codeJournal",
    ),
    libelleJournal: text(
      field(journal, "libelleJournal", "libelle_journal"),
      "journal.libelleJournal",
    ),
    typeJournal: text(
      field(journal, "typeJournal", "type_journal"),
      "journal.typeJournal",
    ),
  };
}

const normaliserLigne = (value, index) => {
  const path = `ecriture.lignes.${index}`;
  const line = record(value, path);
  const ordre = field(line, "ordre");
  if (!Number.isSafeInteger(ordre) || ordre < 1) throw invalid(`${path}.ordre`);
  return {
    id: id(line.id, `${path}.id`),
    compteId: id(field(line, "compteId", "compte_id"), `${path}.compteId`),
    debitCentimes: cents(
      field(line, "debitCentimes", "debit_centimes"),
      `${path}.debitCentimes`,
    ),
    creditCentimes: cents(
      field(line, "creditCentimes", "credit_centimes"),
      `${path}.creditCentimes`,
    ),
    ordre,
  };
};

export function normaliserEcriture(value) {
  const entry = record(value, "ecriture");
  if (!Array.isArray(entry.lignes)) throw invalid("ecriture.lignes");
  return {
    id: id(entry.id, "ecriture.id"),
    dateEcriture: date(
      field(entry, "dateEcriture", "date_ecriture"),
      "ecriture.dateEcriture",
    ),
    reference: text(entry.reference, "ecriture.reference"),
    libelleEcriture: text(
      field(entry, "libelleEcriture", "libelle_ecriture"),
      "ecriture.libelleEcriture",
    ),
    journalId: id(
      field(entry, "journalId", "journal_id"),
      "ecriture.journalId",
    ),
    utilisateurId: id(
      field(entry, "utilisateurId", "utilisateur_id", "user_id"),
      "ecriture.utilisateurId",
    ),
    lignes: entry.lignes.map(normaliserLigne),
  };
}

export function normaliserDeclarationTva(value) {
  const declaration = record(value, "declarationTva");
  return {
    id: id(declaration.id, "declarationTva.id"),
    periodeDebut: date(
      field(declaration, "periodeDebut", "periode_debut"),
      "declarationTva.periodeDebut",
    ),
    periodeFin: date(
      field(declaration, "periodeFin", "periode_fin"),
      "declarationTva.periodeFin",
    ),
    tvaCollecteeCentimes: cents(
      field(declaration, "tvaCollecteeCentimes", "tva_collectee_centimes"),
      "declarationTva.tvaCollecteeCentimes",
    ),
    tvaDeductibleCentimes: cents(
      field(declaration, "tvaDeductibleCentimes", "tva_deductible_centimes"),
      "declarationTva.tvaDeductibleCentimes",
    ),
    montantNetCentimes: signedCents(
      field(declaration, "montantNetCentimes", "montant_net_centimes"),
      "declarationTva.montantNetCentimes",
    ),
    dateGeneration: text(
      field(declaration, "dateGeneration", "date_generation"),
      "declarationTva.dateGeneration",
    ),
    utilisateurId: id(
      field(declaration, "utilisateurId", "utilisateur_id", "user_id"),
      "declarationTva.utilisateurId",
    ),
  };
}

export function normaliserRapportJournal(value) {
  if (!Array.isArray(value)) throw invalid("rapportJournal");
  return value.map(normaliserEcriture);
}

export function normaliserGrandLivre(value) {
  const grandLivre = record(value, "grandLivre");
  if (!Array.isArray(grandLivre.lignes)) throw invalid("grandLivre.lignes");
  return {
    compte: normaliserCompte(grandLivre.compte),
    soldeOuvertureCentimes: signedCents(
      field(grandLivre, "soldeOuvertureCentimes", "solde_ouverture_centimes"),
      "grandLivre.soldeOuvertureCentimes",
    ),
    lignes: grandLivre.lignes.map((value, index) => {
      const path = `grandLivre.lignes.${index}`;
      const ligne = record(value, path);
      return {
        id: id(ligne.id, `${path}.id`),
        ecriture: normaliserEcriture(ligne.ecriture),
        debitCentimes: cents(
          field(ligne, "debitCentimes", "debit_centimes"),
          `${path}.debitCentimes`,
        ),
        creditCentimes: cents(
          field(ligne, "creditCentimes", "credit_centimes"),
          `${path}.creditCentimes`,
        ),
        soldeCentimes: signedCents(
          field(ligne, "soldeCentimes", "solde_centimes"),
          `${path}.soldeCentimes`,
        ),
      };
    }),
    soldeClotureCentimes: signedCents(
      field(grandLivre, "soldeClotureCentimes", "solde_cloture_centimes"),
      "grandLivre.soldeClotureCentimes",
    ),
  };
}

export function normaliserBalance(value) {
  const balance = record(value, "balance");
  if (!Array.isArray(balance.lignes)) throw invalid("balance.lignes");
  const equilibree = field(balance, "equilibree");
  if (typeof equilibree !== "boolean") throw invalid("balance.equilibree");
  const ecrituresDesequilibrees = field(
    balance,
    "ecrituresDesequilibrees",
    "ecritures_desequilibrees",
  );
  if (!Array.isArray(ecrituresDesequilibrees))
    throw invalid("balance.ecrituresDesequilibrees");
  return {
    lignes: balance.lignes.map((value, index) => {
      const path = `balance.lignes.${index}`;
      const ligne = record(value, path);
      return {
        compte: normaliserCompte(ligne.compte),
        soldeInitialCentimes: signedCents(
          field(ligne, "soldeInitialCentimes", "solde_initial_centimes"),
          `${path}.soldeInitialCentimes`,
        ),
        mouvementDebitCentimes: cents(
          field(ligne, "mouvementDebitCentimes", "mouvement_debit_centimes"),
          `${path}.mouvementDebitCentimes`,
        ),
        mouvementCreditCentimes: cents(
          field(ligne, "mouvementCreditCentimes", "mouvement_credit_centimes"),
          `${path}.mouvementCreditCentimes`,
        ),
        soldeDebiteurCentimes: cents(
          field(ligne, "soldeDebiteurCentimes", "solde_debiteur_centimes"),
          `${path}.soldeDebiteurCentimes`,
        ),
        soldeCrediteurCentimes: cents(
          field(ligne, "soldeCrediteurCentimes", "solde_crediteur_centimes"),
          `${path}.soldeCrediteurCentimes`,
        ),
      };
    }),
    totalDebitCentimes: cents(
      field(balance, "totalDebitCentimes", "total_debit_centimes"),
      "balance.totalDebitCentimes",
    ),
    totalCreditCentimes: cents(
      field(balance, "totalCreditCentimes", "total_credit_centimes"),
      "balance.totalCreditCentimes",
    ),
    equilibree,
    ecrituresDesequilibrees: ecrituresDesequilibrees.map((reference, index) =>
      text(reference, `balance.ecrituresDesequilibrees.${index}`),
    ),
  };
}

export function normaliserResumeTva(value) {
  const resume = record(value, "resumeTva");
  return {
    tvaCollecteeCentimes: signedCents(
      field(resume, "tvaCollecteeCentimes", "tva_collectee_centimes"),
      "resumeTva.tvaCollecteeCentimes",
    ),
    tvaDeductibleCentimes: signedCents(
      field(resume, "tvaDeductibleCentimes", "tva_deductible_centimes"),
      "resumeTva.tvaDeductibleCentimes",
    ),
    montantNetCentimes: signedCents(
      field(resume, "montantNetCentimes", "montant_net_centimes"),
      "resumeTva.montantNetCentimes",
    ),
    aPayerCentimes: cents(
      field(resume, "aPayerCentimes", "a_payer_centimes"),
      "resumeTva.aPayerCentimes",
    ),
    creditCentimes: cents(
      field(resume, "creditCentimes", "credit_centimes"),
      "resumeTva.creditCentimes",
    ),
  };
}
