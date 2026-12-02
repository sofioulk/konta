/** @typedef {"Actif" | "Passif" | "Charges" | "Produits" | "Trésorerie" | "Capitaux"} TypeCompte */

/**
 * @typedef {Object} Utilisateur
 * @property {string} id
 * @property {string} nom
 * @property {string} email
 */

/**
 * @typedef {Object} Compte
 * @property {string} id
 * @property {string} numeroCompte
 * @property {string} libelleCompte
 * @property {TypeCompte} typeCompte
 */

/**
 * Editable account draft. An ID is present only when updating an existing account;
 * it identifies the URL target and is never part of the request body.
 * @typedef {Object} CompteSaisie
 * @property {string} [id]
 * @property {string} numeroCompte
 * @property {string} libelleCompte
 * @property {TypeCompte} typeCompte
 */

/**
 * @typedef {Object} Journal
 * @property {string} id
 * @property {string} codeJournal
 * @property {string} libelleJournal
 * @property {string} typeJournal
 */

/**
 * @typedef {Object} LigneEcriture
 * @property {string} id
 * @property {string} compteId
 * @property {number} debitCentimes
 * @property {number} creditCentimes
 * @property {number} ordre
 */

/**
 * Local line draft. Its optional ID is a UI key, not a persisted identity.
 * @typedef {Object} LigneEcritureSaisie
 * @property {string} [id]
 * @property {string} compteId
 * @property {number} debitCentimes
 * @property {number} creditCentimes
 * @property {number} [ordre]
 */

/**
 * @typedef {Object} Ecriture
 * @property {string} id
 * @property {string} dateEcriture
 * @property {string} reference
 * @property {string} libelleEcriture
 * @property {string} journalId
 * @property {string} utilisateurId
 * @property {LigneEcriture[]} lignes
 */

/**
 * Editable entry draft. The optional ID selects an existing entry for updates.
 * The authenticated user and persisted line IDs come only from the response.
 * @typedef {Object} EcritureSaisie
 * @property {string} [id]
 * @property {string} dateEcriture
 * @property {string} reference
 * @property {string} libelleEcriture
 * @property {string} journalId
 * @property {LigneEcritureSaisie[]} lignes
 */

/**
 * @typedef {Object} DeclarationTva
 * @property {string} id
 * @property {string} periodeDebut
 * @property {string} periodeFin
 * @property {number} tvaCollecteeCentimes
 * @property {number} tvaDeductibleCentimes
 * @property {number} montantNetCentimes
 * @property {string} dateGeneration
 * @property {string} utilisateurId
 */

/**
 * Snapshot creation request. The server calculates and freezes all amounts.
 * @typedef {Object} DeclarationTvaSaisie
 * @property {string} periodeDebut
 * @property {string} periodeFin
 */

/**
 * @typedef {Object} Periode
 * @property {string} debut
 * @property {string} fin
 */

export {};
