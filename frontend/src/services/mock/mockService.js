import {
  comptesDemo,
  ecrituresDemo,
  journauxDemo,
  utilisateurDemo,
} from "./demoData";
import { ServiceError } from "@/services/errors";
import { validerEcriture } from "@/domain/entryValidation";
import { calculerBalance } from "@/domain/balance";
import { calculerGrandLivre } from "@/domain/ledger";
import { dansPeriode } from "@/domain/selectors";
import { calculerTva } from "@/domain/tva";
const clone = (v) => structuredClone(v);
let entries = clone(ecrituresDemo),
  comptes = clone(comptesDemo),
  declarations = [],
  current = null;
const wait = () => new Promise((r) => setTimeout(r, 120));
export const mockAccountingService = {
  async rapportJournal(periode) {
    return clone(dansPeriode(entries, periode));
  },
  async rapportGrandLivre(compteId, periode) {
    const compte = comptes.find((c) => c.id === compteId);
    if (!compte) throw new ServiceError("Compte introuvable.", 404);
    return clone(calculerGrandLivre(compte, entries, periode));
  },
  async rapportBalance(periode) {
    return clone(calculerBalance(comptes, entries, periode));
  },
  async resumeTva(periode) {
    return calculerTva(comptes, entries, periode);
  },
  async listerComptes() {
    await wait();
    return clone(comptes);
  },
  async enregistrerCompte(compte) {
    if (!/^\d{4,10}$/.test(compte.numeroCompte) || !compte.libelleCompte.trim())
      throw new ServiceError(
        "Numéro (4 à 10 chiffres) et libellé requis.",
        422,
      );
    if (
      comptes.some(
        (c) => c.numeroCompte === compte.numeroCompte && c.id !== compte.id,
      )
    )
      throw new ServiceError("Ce numéro de compte existe déjà.", 409);
    comptes = [...comptes.filter((c) => c.id !== compte.id), clone(compte)];
    return clone(compte);
  },
  async supprimerCompte(id) {
    if (entries.some((e) => e.lignes.some((l) => l.compteId === id)))
      throw new ServiceError(
        "Un compte utilisé ne peut pas être supprimé.",
        409,
      );
    comptes = comptes.filter((c) => c.id !== id);
  },
  async listerJournaux() {
    await wait();
    return clone(journauxDemo);
  },
  async listerEcritures() {
    await wait();
    return clone(entries);
  },
  async obtenirEcriture(id) {
    await wait();
    const e = entries.find((x) => x.id === id);
    if (!e) throw new ServiceError("Écriture introuvable.", 404);
    return clone(e);
  },
  async creerEcriture(e) {
    await wait();
    const errors = validerEcriture(e, entries, comptes, journauxDemo);
    if (errors.length)
      throw new ServiceError(errors.map((e) => e.message).join(" "), 422);
    const v = { ...clone(e), id: e.id || crypto.randomUUID() };
    entries = [...entries, v];
    return clone(v);
  },
  async modifierEcriture(e) {
    await wait();
    if (!entries.some((x) => x.id === e.id))
      throw new ServiceError("Écriture introuvable.", 404);
    const errors = validerEcriture(e, entries, comptes, journauxDemo);
    if (errors.length)
      throw new ServiceError(errors.map((e) => e.message).join(" "), 422);
    entries = entries.map((x) => (x.id === e.id ? clone(e) : x));
    return clone(e);
  },
  async supprimerEcriture(id) {
    await wait();
    if (!entries.some((e) => e.id === id))
      throw new ServiceError("Écriture introuvable.", 404);
    entries = entries.filter((x) => x.id !== id);
  },
  async listerDeclarationsTva() {
    return clone(declarations);
  },
  async creerDeclarationTva(d) {
    const tva = calculerTva(comptes, entries, {
      debut: d.periodeDebut,
      fin: d.periodeFin,
    });
    const saved = {
      ...clone(d),
      tvaCollecteeCentimes: tva.tvaCollecteeCentimes,
      tvaDeductibleCentimes: tva.tvaDeductibleCentimes,
      montantNetCentimes: tva.montantNetCentimes,
    };
    declarations = [saved, ...declarations];
    return clone(saved);
  },
  async reinitialiserDemo() {
    comptes = clone(comptesDemo);
    entries = clone(ecrituresDemo);
    declarations = [];
  },
};
export const mockAuthService = {
  async modifierProfil(nom, email) {
    if (!current) throw new ServiceError("Session expirée.", 401);
    if (!nom.trim() || !email.includes("@"))
      throw new ServiceError("Nom et adresse e-mail valides requis.", 422);
    current = { ...current, nom: nom.trim(), email: email.trim() };
    return clone(current);
  },
  async utilisateur() {
    return clone(current);
  },
  async connexion(email, pwd) {
    await wait();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || pwd.length < 6)
      throw new ServiceError(
        "Saisissez votre adresse e-mail et votre mot de passe.",
        422,
      );
    current = utilisateurDemo;
    return clone(current);
  },
  async inscription(nom, email, pwd) {
    await wait();
    if (
      !nom.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      pwd.length < 6
    )
      throw new ServiceError(
        "Renseignez tous les champs (6 caractères minimum pour le mot de passe).",
        422,
      );
    current = { ...utilisateurDemo, nom, email };
    return clone(current);
  },
  async deconnexion() {
    current = null;
  },
};
