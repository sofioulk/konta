const comparerIds = (a, b) =>
  a.length - b.length || a.localeCompare(b);
export const comparerEcritures = (a, b) =>
  a.dateEcriture.localeCompare(b.dateEcriture) || comparerIds(a.id, b.id);
export const comparerEcrituresComptables = (journaux) => {
  const codes = new Map(journaux.map((journal) => [journal.id, journal.codeJournal]));
  return (a, b) =>
    a.dateEcriture.localeCompare(b.dateEcriture) ||
    codes.get(a.journalId).localeCompare(codes.get(b.journalId)) ||
    a.numeroEcriture - b.numeroEcriture ||
    comparerIds(a.id, b.id);
};
export const dansPeriode = (es, p) =>
  es
    .filter((e) => e.dateEcriture >= p.debut && e.dateEcriture <= p.fin)
    .sort(comparerEcritures);
export const totaux = (es) =>
  es
    .flatMap((e) => e.lignes)
    .reduce(
      (a, l) => ({
        debitCentimes: additionnerCentimes(a.debitCentimes, l.debitCentimes),
        creditCentimes: additionnerCentimes(a.creditCentimes, l.creditCentimes),
      }),
      { debitCentimes: 0, creditCentimes: 0 },
    );
export const activiteJournaux = (js, es) =>
  js.map((journal) => {
    const entries = es.filter((e) => e.journalId === journal.id);
    return {
      journal,
      nombre: entries.length,
      montantCentimes: totaux(entries).debitCentimes,
    };
  });
export function mouvementsQuotidiens(es, p) {
  const parDate = new Map();
  for (const ecriture of es) {
    if (!parDate.has(ecriture.dateEcriture)) parDate.set(ecriture.dateEcriture, []);
    parDate.get(ecriture.dateEcriture).push(ecriture);
  }
  let cumul = 0,
    nombre = 0;
  return Array.from(
    {
      length: joursDansMois(p),
    },
    (_, i) => {
      const date = p + "-" + String(i + 1).padStart(2, "0"),
        entries = parDate.get(date) ?? [],
        jourCentimes = totaux(entries).debitCentimes;
      cumul = additionnerCentimes(cumul, jourCentimes);
      nombre += entries.length;
      return { date, jourCentimes, cumulCentimes: cumul, nombre };
    },
  );
}
export const journalColor = (code) =>
  `var(--journal-${["AC", "VE", "BQ", "CA", "OD"].includes(code) ? code : "OD"})`;
export const numeroDefinitif = (ecriture, journal) =>
  `${journal?.codeJournal ?? "?"}-${String(ecriture.numeroEcriture).padStart(6, "0")}`;
export const identificationEcriture = (ecriture, journal) =>
  ecriture.validatedAt === null ? "Brouillon · ID " + ecriture.id :
    numeroDefinitif(ecriture, journal);
export const contrepassationDirecte = (ecriture, ecritures) =>
  ecritures.find((candidate) => candidate.contrepassationDeId === ecriture.id);
export const statutEcriture = (ecriture, ecritures) => {
  if (ecriture.validatedAt === null)
    return ecriture.contrepassationDeId === null ? "Brouillon" : "Brouillon de contrepassation";
  const reversal = contrepassationDirecte(ecriture, ecritures);
  if (reversal?.validatedAt) return "Contrepassée";
  if (reversal) return "Validée · contrepassation en cours";
  return ecriture.contrepassationDeId === null ? "Validée" : "Contrepassation validée";
};
export function etatEquilibre(debitCentimes, creditCentimes) {
  const max = Math.max(debitCentimes, creditCentimes, 1);
  return {
    debitCentimes,
    creditCentimes,
    ecartCentimes: Math.abs(debitCentimes - creditCentimes),
    equilibree: debitCentimes > 0 && debitCentimes === creditCentimes,
    vide: debitCentimes === 0 && creditCentimes === 0,
    arcDebit: (debitCentimes / max) * 50,
    arcCredit: (creditCentimes / max) * 50,
  };
}
import { additionnerCentimes } from "@/utils/money";
import { joursDansMois } from "@/utils/dates";
import { normaliserRecherche } from "@/utils/search";
export const typesCompte = [
  "Financement permanent", "Actif", "Passif", "Trésorerie",
  "Charges", "Produits", "Résultats",
];
const typeParClasse = [null, typesCompte[0], typesCompte[1], typesCompte[1],
  typesCompte[2], typesCompte[3], typesCompte[4], typesCompte[5], typesCompte[6]];
export const typePourNumero = (numero) =>
  typeof numero === "string" && /^[1-8][0-9]{3,9}$/.test(numero)
    ? typeParClasse[Number(numero[0])]
    : null;
export const utilisationCompte = (compte, ecritures) => {
  const lignes = ecritures.flatMap((ecriture) => ecriture.lignes
    .filter((ligne) => ligne.compteId === compte.id)
    .map(() => ecriture));
  const valide = lignes.some((ecriture) => ecriture.validatedAt !== null);
  const racineTva = ["3455", "4455"].includes(compte.numeroCompte);
  return {
    lignes: lignes.length,
    numeroVerrouille: racineTva || lignes.length > 0,
    libelleVerrouille: valide,
    suppressionVerrouillee: racineTva || lignes.length > 0,
    racineTva,
    valide,
  };
};
export function indexerUtilisationComptes(comptes, ecritures) {
  const usage = new Map(comptes.map((compte) => [compte.id, {
    lignes: 0,
    valide: false,
  }]));
  for (const ecriture of ecritures) {
    for (const ligne of ecriture.lignes) {
      const compte = usage.get(ligne.compteId);
      if (!compte) continue;
      compte.lignes++;
      if (ecriture.validatedAt !== null) compte.valide = true;
    }
  }
  return new Map(comptes.map((compte) => {
    const { lignes, valide } = usage.get(compte.id);
    const racineTva = compte.numeroCompte === "3455" || compte.numeroCompte === "4455";
    return [compte.id, {
      lignes,
      numeroVerrouille: racineTva || lignes > 0,
      libelleVerrouille: valide,
      suppressionVerrouillee: racineTva || lignes > 0,
      racineTva,
      valide,
    }];
  }));
}
export const ecrituresValidees = (ecritures, bornes) =>
  ecritures.filter((ecriture) => ecriture.validatedAt !== null &&
    (!bornes || (ecriture.dateEcriture >= bornes.debut && ecriture.dateEcriture <= bornes.fin)));
export const historiqueValide = (ecritures, fin) =>
  ecrituresValidees(ecritures).filter((ecriture) => ecriture.dateEcriture <= fin);
export const libelleRechercheEcriture = (ecriture, journal) =>
  [identificationEcriture(ecriture, journal), ecriture.referencePiece, ecriture.libelleEcriture]
    .filter(Boolean).join(" · ");
export const filtrerEcritures = (ecritures, comptes, journaux, bornes, code, status, query) => {
  const text = normaliserRecherche(query);
  return ecritures.filter((e) => {
    if (e.dateEcriture < bornes.debut || e.dateEcriture > bornes.fin) return false;
    const journal = journaux.find((j) => j.id === e.journalId);
    if (code && journal?.codeJournal !== code) return false;
    if (status !== "all" && (e.validatedAt === null ? "draft" : "validated") !== status) return false;
    if (!text) return true;
    const search = normaliserRecherche([e.libelleEcriture, e.referencePiece ?? "", e.numeroEcriture ?? "",
      identificationEcriture(e, journal),
      ...e.lignes.flatMap((line) => {
        const account = comptes.find((c) => c.id === line.compteId);
        return [account?.numeroCompte ?? "", account?.libelleCompte ?? ""];
      })].join(" "));
    return search.includes(text);
  }).sort((a, b) => comparerEcritures(b, a));
};
export const activiteJournauxValidee = (journaux, ecritures, bornes) =>
  activiteJournaux(journaux, ecrituresValidees(ecritures, bornes));
