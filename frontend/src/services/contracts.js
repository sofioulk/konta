/** @import { Compte, CompteSaisie, DeclarationTva, DeclarationTvaSaisie, Ecriture, EcritureSaisie, Journal, Utilisateur } from "@/types" */

/**
 * @typedef {Object} AccountingService
 * @property {() => Promise<Compte[]>} listerComptes
 * @property {(compte: CompteSaisie, existe?: boolean) => Promise<Compte>} enregistrerCompte
 * @property {(id: string) => Promise<void>} supprimerCompte
 * @property {() => Promise<Journal[]>} listerJournaux
 * @property {() => Promise<Ecriture[]>} listerEcritures
 * @property {(id: string) => Promise<Ecriture>} obtenirEcriture
 * @property {(e: EcritureSaisie) => Promise<Ecriture>} creerEcriture
 * @property {(e: EcritureSaisie) => Promise<Ecriture>} modifierEcriture
 * @property {(id: string) => Promise<void>} supprimerEcriture
 * @property {() => Promise<DeclarationTva[]>} listerDeclarationsTva
 * @property {(d: DeclarationTvaSaisie) => Promise<DeclarationTva>} creerDeclarationTva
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
