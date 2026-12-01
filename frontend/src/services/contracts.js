/** @import { Compte, DeclarationTva, Ecriture, Journal, Utilisateur, Periode, } from "@/types" */

/** @import { Balance } from "@/domain/balance" */

/** @import { GrandLivreCompte } from "@/domain/ledger" */

/** @import { ResumeTva } from "@/domain/tva" */

/**
 * @typedef {Object} AccountingService
 * @property {(periode: Periode) => Promise<Ecriture[]>} rapportJournal
 * @property {(compteId: string, periode: Periode) => Promise<GrandLivreCompte>} rapportGrandLivre
 * @property {(periode: Periode) => Promise<Balance>} rapportBalance
 * @property {(periode: Periode) => Promise<ResumeTva>} resumeTva
 * @property {() => Promise<Compte[]>} listerComptes
 * @property {(compte: Compte, existe?: boolean) => Promise<Compte>} enregistrerCompte
 * @property {(id: string) => Promise<void>} supprimerCompte
 * @property {() => Promise<Journal[]>} listerJournaux
 * @property {() => Promise<Ecriture[]>} listerEcritures
 * @property {(id: string) => Promise<Ecriture>} obtenirEcriture
 * @property {(e: Ecriture) => Promise<Ecriture>} creerEcriture
 * @property {(e: Ecriture) => Promise<Ecriture>} modifierEcriture
 * @property {(id: string) => Promise<void>} supprimerEcriture
 * @property {() => Promise<DeclarationTva[]>} listerDeclarationsTva
 * @property {(d: DeclarationTva) => Promise<DeclarationTva>} creerDeclarationTva
 * @property {() => Promise<void>} [reinitialiserDemo]
 */

/**
 * @typedef {Object} AuthService
 * @property {(nom: string, email: string) => Promise<Utilisateur>} modifierProfil
 * @property {() => Promise<Utilisateur | null>} utilisateur
 * @property {(email: string, motDePasse: string) => Promise<Utilisateur>} connexion
 * @property {(nom: string, email: string, motDePasse: string) => Promise<Utilisateur>} inscription
 * @property {() => Promise<void>} deconnexion
 */

export {};
