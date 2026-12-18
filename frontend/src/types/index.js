/** @typedef {"Financement permanent" | "Actif" | "Passif" | "Trésorerie" | "Charges" | "Produits" | "Résultats"} TypeCompte */

/**
 * @typedef {Object} Utilisateur
 * @property {string} id
 * @property {string} nom
 * @property {string} email
 * @property {string | null} nomEntreprise
 */

/**
 * @typedef {Object} Compte
 * @property {string} id
 * @property {string} numeroCompte
 * @property {string} libelleCompte
 * @property {TypeCompte} typeCompte Server-derived.
 */

/**
 * Editable account draft. An ID is present only when updating an existing account;
 * it identifies the URL target and is never part of the request body.
 * @typedef {Object} CompteSaisie
 * @property {string} [id]
 * @property {string} numeroCompte
 * @property {string} libelleCompte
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
 */

/**
 * @typedef {Object} Ecriture
 * @property {string} id
 * @property {string} dateEcriture
 * @property {string | null} referencePiece
 * @property {string | null} datePiece
 * @property {string} libelleEcriture
 * @property {string} journalId
 * @property {string} utilisateurId
 * @property {number | null} numeroEcriture
 * @property {string | null} validatedAt Draft when null, validated otherwise.
 * @property {string | null} createdAt
 * @property {string | null} updatedAt
 * @property {string | null} contrepassationDeId
 * @property {string} revision Opaque revision for If-Match.
 * @property {LigneEcriture[]} lignes
 */

/**
 * Editable entry draft. The optional ID selects an existing entry for updates.
 * The authenticated user and persisted line IDs come only from the response.
 * @typedef {Object} EcritureSaisie
 * @property {string} [id]
 * @property {string} dateEcriture
 * @property {string | null} referencePiece
 * @property {string | null} datePiece
 * @property {string} libelleEcriture
 * @property {string} journalId
 * @property {string} [revision]
 * @property {string | null} [contrepassationDeId]
 * @property {LigneEcritureSaisie[]} lignes
 */

/**
 * @typedef {Object} RecapitulatifTva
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
 * @typedef {Object} RecapitulatifTvaSaisie
 * @property {string} periodeDebut
 * @property {string} periodeFin
 * @property {number} tvaFactureeAttendueCentimes
 * @property {number} tvaRecuperableAttendueCentimes
 */

/**
 * @typedef {Object} Periode
 * @property {string} debut
 * @property {string} fin
 */

export {};
