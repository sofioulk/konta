import { describe, expect, it } from "vitest";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";
import { calculerRapports } from "@/hooks/useRapports";
import { calculerGrandLivre } from "./ledger";
import { verifierIntegrite } from "./entryValidation";
import { comparerEcrituresComptables } from "./selectors";
import { MonetaryLimitError } from "@/utils/money";

const novembre = { debut: "2026-11-01", fin: "2026-11-30" };
const decembre = { debut: "2026-12-01", fin: "2026-12-31" };
const janvier = { debut: "2027-01-01", fin: "2027-01-31" };
const data = (ecritures = ecrituresReference) => ({
  comptes: comptesReference, journaux: journauxDemo, ecritures,
});
const report = (ecritures, bornes, mois) =>
  calculerRapports(data(ecritures), bornes, mois, "u1");
const account = (numero) => comptesReference.find((c) => c.numeroCompte === numero);
const balanceTotals = (r) => r.balance.lignes.reduce((totals, line) => {
  totals.debit += line.soldeDebiteurCentimes;
  totals.credit += line.soldeCrediteurCentimes;
  return totals;
}, { debit: 0, credit: 0 });

describe("rapports comptables communs", () => {
  it("reporte novembre en décembre et garde les mouvements mensuels distincts", () => {
    const nov = report(ecrituresReference, novembre, "2026-11");
    const dec = report(ecrituresReference, decembre, "2026-12");
    expect(nov.totaux).toEqual({ debitCentimes: 322000, creditCentimes: 322000 });
    expect(dec.totaux).toEqual({ debitCentimes: 322000, creditCentimes: 322000 });
    expect(dec.balance.totalDebitCentimes).toBe(322000);
    expect(dec.balance.totalCreditCentimes).toBe(322000);
    expect(dec.balance.equilibree).toBe(true);
    const opening = dec.balance.lignes.reduce((sum, line) => ({
      debit: sum.debit + Math.max(0, line.soldeInitialCentimes),
      credit: sum.credit + Math.max(0, -line.soldeInitialCentimes),
    }), { debit: 0, credit: 0 });
    expect(opening).toEqual({ debit: 322000, credit: 322000 });
    expect(balanceTotals(nov)).toEqual({ debit: 322000, credit: 322000 });
    expect(balanceTotals(dec)).toEqual({ debit: 370000, credit: 370000 });
    const bank = calculerGrandLivre(account("5141"), ecrituresReference, decembre, journauxDemo);
    expect(bank.soldeOuvertureCentimes).toBe(200000);
    expect(bank.lignes.reduce((sum, line) => sum + line.debitCentimes, 0)).toBe(130000);
    expect(bank.lignes.reduce((sum, line) => sum + line.creditCentimes, 0)).toBe(72000);
    expect(bank.soldeClotureCentimes).toBe(258000);
    expect(calculerGrandLivre(account("5161"), ecrituresReference, decembre, journauxDemo))
      .toMatchObject({ soldeOuvertureCentimes: 50000, soldeClotureCentimes: 40000 });
    expect(dec.activite.find((x) => x.journal.codeJournal === "BQ"))
      .toMatchObject({ nombre: 3, montantCentimes: 202000 });
  });

  it("conserve les soldes d'ouverture durant un mois sans mouvements", () => {
    const jan = report(ecrituresReference, janvier, "2027-01");
    expect(jan.entries).toEqual([]);
    expect(jan.totaux).toEqual({ debitCentimes: 0, creditCentimes: 0 });
    expect(jan.balance.totalDebitCentimes).toBe(0);
    expect(jan.balance.equilibree).toBe(true);
    expect(balanceTotals(jan)).toEqual({ debit: 370000, credit: 370000 });
    expect(calculerGrandLivre(account("5141"), ecrituresReference, janvier, journauxDemo))
      .toMatchObject({ soldeOuvertureCentimes: 258000, soldeClotureCentimes: 258000, lignes: [] });
  });

  it("exclut la vente brouillon, puis la réintègre après validation", () => {
    const sale = { ...ecrituresReference[2], validatedAt: null, numeroEcriture: null,
      datePiece: null, referencePiece: null };
    expect(report([...ecrituresReference.slice(0, 2), sale, ...ecrituresReference.slice(3)],
      decembre, "2026-12").totaux.debitCentimes).toBe(202000);
    expect(report(ecrituresReference, decembre, "2026-12").totaux.debitCentimes).toBe(322000);
  });

  it("inclut l'original et sa contrepassation à leurs dates respectives", () => {
    const original = ecrituresReference[2];
    const reversal = { ...original, id: "7", dateEcriture: "2027-01-05",
      datePiece: "2027-01-05", referencePiece: "REV-7", numeroEcriture: 2,
      contrepassationDeId: original.id, lignes: original.lignes.map((line, index) => ({
        ...line, id: String(100 + index), debitCentimes: line.creditCentimes,
        creditCentimes: line.debitCentimes,
      })) };
    const entries = [...ecrituresReference, reversal];
    expect(report(entries, decembre, "2026-12").totaux.debitCentimes).toBe(322000);
    expect(report(entries, janvier, "2027-01").totaux.debitCentimes).toBe(120000);
    expect(calculerGrandLivre(account("3421"), entries, janvier, journauxDemo))
      .toMatchObject({ soldeOuvertureCentimes: 0, soldeClotureCentimes: -120000 });
  });

  it("trie même jour par code, numéro numérique, puis ID canonique", () => {
    const base = ecrituresReference[0];
    const entries = [
      { ...base, id: "9007199254740993", journalId: "jVE", numeroEcriture: 10 },
      { ...base, id: "10", journalId: "jAC", numeroEcriture: 10 },
      { ...base, id: "9", journalId: "jAC", numeroEcriture: 2 },
      { ...base, id: "9007199254740992", journalId: "jAC", numeroEcriture: 10 },
    ];
    expect(entries.sort(comparerEcrituresComptables(journauxDemo)).map((e) => e.id))
      .toEqual(["9", "10", "9007199254740992", "9007199254740993"]);
  });

  it("refuse chaque entrée invalide même si les erreurs se compensent", () => {
    const first = structuredClone(ecrituresReference[0]);
    const second = structuredClone(ecrituresReference[1]);
    first.lignes[0].debitCentimes += 100;
    second.lignes[0].debitCentimes -= 100;
    expect(verifierIntegrite([first, second], comptesReference, journauxDemo,
      novembre.fin, "u1")).toHaveLength(2);
    expect(() => report([first, second], novembre, "2026-11")).toThrow("invalides");
  });

  it.each([
    ["compte absent", (e) => { e.lignes[0].compteId = "absent"; }],
    ["journal absent", (e) => { e.journalId = "absent"; }],
    ["autre propriétaire", (e) => { e.utilisateurId = "other"; }],
    ["date invalide", (e) => { e.dateEcriture = "2026-11-31"; }],
    ["pièce absente", (e) => { e.datePiece = null; }],
    ["numéro absent", (e) => { e.numeroEcriture = null; }],
    ["position répétée", (e) => { e.lignes[1].ordre = 1; }],
    ["position manquante", (e) => { e.lignes[1].ordre = 4; }],
    ["un seul compte", (e) => { e.lignes.slice(1).forEach((line) => { line.compteId = e.lignes[0].compteId; }); }],
    ["montant négatif", (e) => { e.lignes[0].debitCentimes = -1; }],
  ])("refuse %s", (_, change) => {
    const entry = structuredClone(ecrituresReference[0]);
    change(entry);
    expect(() => report([entry], novembre, "2026-11")).toThrow("invalides");
  });

  it("refuse une classe de compte fausse et un numéro définitif répété", () => {
    expect(() => calculerRapports({ ...data(), comptes: comptesReference.map((c) =>
      c.numeroCompte === "5141" ? { ...c, typeCompte: "Passif" } : c) },
    novembre, "2026-11", "u1")).toThrow("invalides");
    const duplicate = { ...ecrituresReference[0], id: "70", lignes: ecrituresReference[0].lignes
      .map((line, index) => ({ ...line, id: String(700 + index) })) };
    expect(() => report([...ecrituresReference, duplicate], novembre, "2026-11"))
      .toThrow("invalides");
    expect(() => calculerRapports({ ...data(), comptes: comptesReference.map((c) =>
      c.numeroCompte === "7111" ? { ...c, typeCompte: "Passif" } : c) },
    novembre, "2026-11", "u1")).toThrow("invalides");
  });

  it("distingue le dépassement du cumul de la limite monétaire", () => {
    const huge = (entry, id, number) => ({ ...entry, id, numeroEcriture: number,
      lignes: [
        { ...entry.lignes[0], id: `${id}1`, debitCentimes: Number.MAX_SAFE_INTEGER, creditCentimes: 0 },
        { ...entry.lignes[1], id: `${id}2`, debitCentimes: 0, creditCentimes: Number.MAX_SAFE_INTEGER },
      ] });
    expect(() => report([
      huge(ecrituresReference[0], "50", 5),
      huge(ecrituresReference[0], "51", 6),
    ], novembre, "2026-11")).toThrow(MonetaryLimitError);
  });
});
