import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";
import { calculerRapports, useRapports } from "@/hooks/useRapports";
import Dashboard from "@/pages/Dashboard";
import Balance from "@/pages/Balance";
import GrandLivre from "@/pages/GrandLivre";
import ListeEcritures from "@/pages/Ecritures/ListeEcritures";
import { EntryDetail } from "@/components/accounting/EntryDetail";
import { FlowBeams } from "@/components/motion/FlowBeams";
import { preparerFlux } from "./flow";
import { calculerTva } from "./tva";
import { calculerGrandLivre } from "./ledger";
import { verifierIntegrite } from "./entryValidation";
import { comparerEcrituresComptables } from "./selectors";
import { MonetaryLimitError, formatMoney } from "@/utils/money";

const contexte = vi.hoisted(() => ({ data: null }));
vi.mock("@/context/DataContext", () => ({ useData: () => contexte.data }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ utilisateur: { id: "u1", nom: "Étudiant" } }) }));
vi.mock("@/context/PeriodContext", async (original) => ({
  ...await original(), usePeriod: () => ({ periode: "2026-12" }),
}));
vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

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
beforeEach(() => {
  contexte.data = { ...data(), fraicheur: "fresh", actualisation: false,
    mutationEnCours: false, reviewRequired: false };
});
const markup = (component) => renderToStaticMarkup(<MemoryRouter>{component}</MemoryRouter>);
const reversalOf = (original, id = "9007199254740993", date = "2027-01-05") => ({
  ...original, id, dateEcriture: date, datePiece: date, numeroEcriture: 20,
  contrepassationDeId: original.id,
  lignes: original.lignes.map((line, index) => ({ ...line, id: `${id}${index}`,
    debitCentimes: line.creditCentimes, creditCentimes: line.debitCentimes })),
});

describe("présentation comptable", () => {
  it("annonce un brouillon confirmé sans annoncer une mise à jour des rapports", () => {
    const html = markup(<FlowBeams reference="Brouillon enregistré (non comptabilisé)"
      flux={preparerFlux(ecrituresReference[2].lignes, comptesReference)} />);
    expect(html).toContain('class="flow-overlay" role="status"');
    expect(html).toContain('<span class="sr-only">Brouillon enregistré.</span>');
    expect(html).not.toContain("rapports mis à jour");
  });

  it.each([false, true])("précise l'absence d'écriture validée, avec brouillon : %s", (withDraft) => {
    const draft = { ...ecrituresReference[2], validatedAt: null, numeroEcriture: null,
      datePiece: null, referencePiece: null };
    contexte.data.ecritures = withDraft ? [draft] : [];
    const html = markup(<Dashboard />);
    expect(html.match(/Aucune écriture validée sur la période\./g)).toHaveLength(2);
    expect(html).not.toContain("Aucune écriture sur la période.");
    expect(report(contexte.data.ecritures, decembre, "2026-12").entries).toEqual([]);
  });

  it("affiche les mêmes montants et situations TVA que le rapport, sans proportions fictives", () => {
    const sale = ecrituresReference[2];
    const purchase = { ...ecrituresReference[1], dateEcriture: "2026-12-02", datePiece: "2026-12-02" };
    const offsettingPurchase = { ...purchase, lignes: purchase.lignes.map((line) => ({
      ...line, debitCentimes: line.debitCentimes * 5 / 3, creditCentimes: line.creditCentimes * 5 / 3,
    })) };
    const negativeSale = { ...sale, lignes: sale.lignes.map((line) => ({
      ...line, debitCentimes: line.creditCentimes, creditCentimes: line.debitCentimes,
    })) };
    const negativePurchase = { ...purchase, lignes: purchase.lignes.map((line) => ({
      ...line, debitCentimes: line.creditCentimes, creditCentimes: line.debitCentimes,
    })) };
    for (const [entries, billed, recoverable, billedPercent, recoverablePercent] of [
      [[], 0, 0, null, null],
      [[sale], 20000, 0, 100, 0],
      [[purchase], 0, 12000, 0, 100],
      [[sale, purchase], 20000, 12000, 100, 60],
      [[sale, offsettingPurchase], 20000, 20000, 100, 100],
      [[negativeSale], -20000, 0, null, null],
      [[negativeSale, purchase], -20000, 12000, null, null],
      [[negativePurchase], 0, -12000, null, null],
      [[negativeSale, negativePurchase], -20000, -12000, null, null],
    ]) {
      contexte.data.ecritures = entries;
      const tva = report(entries, decembre, "2026-12").tva;
      expect(tva).toMatchObject({
        tvaCollecteeCentimes: billed, tvaDeductibleCentimes: recoverable,
      });
      const html = markup(<Dashboard />);
      expect(html).toContain(`<strong class="mono dashboard-tva__net-amount">${formatMoney(tva.montantNetCentimes)}</strong>`);
      expect(html).toContain(`<strong class="mono dashboard-tva__component-amount">${formatMoney(billed)}</strong>`);
      expect(html).toContain(`<strong class="mono dashboard-tva__component-amount">${formatMoney(recoverable)}</strong>`);
      if (tva.montantNetCentimes > 0) expect(html).toContain("TVA à payer — indicative");
      else if (tva.montantNetCentimes < 0) expect(html).toContain("Crédit de TVA — indicatif");
      else expect(html).toContain("Solde nul");
      expect(html.includes('class="dashboard-tva__comparison"')).toBe(billedPercent !== null);
      if (billedPercent !== null)
        expect(html).toContain(`class="dashboard-tva__billed" style="width:${billedPercent}%"`);
      if (recoverablePercent !== null)
        expect(html).toContain(`class="dashboard-tva__recoverable" style="width:${recoverablePercent}%"`);
    }
  });
});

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

describe("corrections 4.3a", () => {
  it.each(["44551", "4455123456", "34551", "3455123456"])("inclut la famille TVA %s une seule fois", (numero) => {
    const collected = numero.startsWith("4455");
    const account = { id: "sub", numeroCompte: numero, typeCompte: collected ? "Passif" : "Actif" };
    const entry = { ...ecrituresReference[2], lignes: [
      { compteId: account.id, debitCentimes: collected ? 0 : 20000, creditCentimes: collected ? 20000 : 0 },
      { compteId: account.id, debitCentimes: collected ? 1000 : 0, creditCentimes: collected ? 0 : 1000 },
    ] };
    const result = calculerTva([...comptesReference, account], [entry,
      { ...entry, id: "draft", validatedAt: null },
      { ...entry, id: "future", dateEcriture: "2027-01-01" },
      { ...entry, id: "old", dateEcriture: "2026-11-30" }], decembre);
    expect(result).toMatchObject(collected ?
      { tvaCollecteeCentimes: 19000, tvaDeductibleCentimes: 0, montantNetCentimes: 19000 } :
      { tvaCollecteeCentimes: 0, tvaDeductibleCentimes: 19000, montantNetCentimes: -19000 });
  });

  it.each(["4456", "3456", "4455A", "3455A", "44551234567", "34551234567"])("exclut le numéro TVA %s", (numeroCompte) => {
    expect(calculerTva([...comptesReference, { id: "other", numeroCompte }], [{
      ...ecrituresReference[2], lignes: [{ compteId: "other", debitCentimes: 0, creditCentimes: 20000 }],
    }], decembre).montantNetCentimes).toBe(0);
  });

  it("rapproche la vente sur 44551 avec le calcul Laravel et conserve les racines obligatoires", () => {
    const accounts = [...comptesReference, { id: "sub", numeroCompte: "44551", typeCompte: "Passif" }];
    const sale = structuredClone(ecrituresReference[2]);
    sale.lignes[2].compteId = "sub";
    expect(calculerRapports({ ...data([sale]), comptes: accounts }, decembre, "2026-12", "u1").tva)
      .toMatchObject({ tvaCollecteeCentimes: 20000, montantNetCentimes: 20000 });
    for (const root of ["4455", "3455"])
      expect(() => calculerTva(accounts.filter((c) => c.numeroCompte !== root), [sale], decembre)).toThrow("requis");
  });

  it.each([
    ["original absent", (o, r) => { r.contrepassationDeId = "absent"; }],
    ["original brouillon", (o) => { o.validatedAt = null; o.numeroEcriture = null; }],
    ["propriétaire différent", (o) => { o.utilisateurId = "other"; }],
    ["même sens", (o, r) => { r.lignes = o.lignes.map((l, i) => ({ ...l, id: `wrong${i}` })); }],
    ["comptes inversés", (o, r) => { [r.lignes[1].compteId, r.lignes[2].compteId] = [r.lignes[2].compteId, r.lignes[1].compteId]; }],
    ["positions différentes", (o, r) => { [r.lignes[1].ordre, r.lignes[2].ordre] = [r.lignes[2].ordre, r.lignes[1].ordre]; }],
    ["montants différents", (o, r) => { r.lignes[0].creditCentimes++; r.lignes[1].debitCentimes++; }],
    ["identité de ligne réutilisée", (o, r) => { r.lignes[0].id = o.lignes[0].id; }],
    ["lien vers soi", (o, r) => { r.contrepassationDeId = r.id; }],
    ["cycle", (o, r) => { o.contrepassationDeId = r.id; }],
  ])("refuse la contrepassation : %s", (_, change) => {
    const original = structuredClone(ecrituresReference[2]);
    const reversal = reversalOf(original);
    change(original, reversal);
    expect(() => report([original, reversal], janvier, "2027-01")).toThrow("invalides");
  });

  it("refuse deux contrepassations du même original, y compris un brouillon concurrent", () => {
    const original = ecrituresReference[2], reversal = reversalOf(original);
    for (const validatedAt of [null, reversal.validatedAt]) {
      const duplicate = { ...reversalOf(original, "9007199254740994"), numeroEcriture: 21, validatedAt };
      expect(() => report([original, reversal, duplicate], janvier, "2027-01")).toThrow("invalides");
    }
  });

  it("vérifie toute l'ascendance future sans ajouter ses mouvements", () => {
    const original = { ...ecrituresReference[2], dateEcriture: "2027-02-01" };
    const parent = reversalOf(original, "9007199254740992", "2027-02-02");
    const reversal = reversalOf(parent, "9007199254740993", "2026-12-01");
    reversal.numeroEcriture = 21;
    const result = report([original, parent, reversal], decembre, "2026-12");
    expect(result.entries.map((e) => e.id)).toEqual([reversal.id]);
    expect(result.historique.map((e) => e.id)).toEqual([reversal.id]);
    expect(result.totaux.debitCentimes).toBe(120000);
    expect(result.tva.tvaCollecteeCentimes).toBe(20000);
    expect(calculerGrandLivre(account("3421"), result.historique, decembre, journauxDemo))
      .toMatchObject({ soldeOuvertureCentimes: 0, soldeClotureCentimes: 120000 });
    original.lignes = original.lignes.map((l) => ({ ...l, debitCentimes: l.creditCentimes, creditCentimes: l.debitCentimes }));
    expect(() => report([original, parent, reversal], decembre, "2026-12")).toThrow("invalides");
  });

  it("exclut les ancêtres futurs du cumul de capacité monétaire", () => {
    const original = { ...ecrituresReference[2], dateEcriture: "2027-02-01",
      lignes: [
        { id: "huge1", compteId: "c3421", ordre: 1, debitCentimes: Number.MAX_SAFE_INTEGER, creditCentimes: 0 },
        { id: "huge2", compteId: "c7111", ordre: 2, debitCentimes: 0, creditCentimes: Number.MAX_SAFE_INTEGER },
      ] };
    const reversal = reversalOf(original, "9007199254740993", "2026-12-01");
    const result = report([original, reversal], decembre, "2026-12");
    expect(result.totaux).toEqual({ debitCentimes: Number.MAX_SAFE_INTEGER, creditCentimes: Number.MAX_SAFE_INTEGER });
    expect(result.historique).toEqual([reversal]);
  });

  it("conserve une contrepassation exacte même si l'ordre du tableau des lignes diffère", () => {
    const original = ecrituresReference[2], reversal = reversalOf(original);
    reversal.lignes.reverse();
    expect(report([original, reversal], janvier, "2027-01").tva.tvaCollecteeCentimes).toBe(-20000);
    expect(report([{ ...reversal, validatedAt: null }], janvier, "2027-01").totaux.debitCentimes).toBe(0);
  });

  it("garde une ligne de balance par compte sans reconstruire les comptes inactifs", () => {
    const empty = report([], decembre, "2026-12");
    expect(empty.balance.lignes).toHaveLength(comptesReference.length);
    expect(empty.balance.lignes.every((l) => l.mouvementDebitCentimes === 0 && l.soldeInitialCentimes === 0)).toBe(true);
  });

  it.each([
    { actualisation: true }, { mutationEnCours: true }, { reviewRequired: true },
    { fraicheur: "uncertain" }, { fraicheur: "stale" }, { fraicheur: "loading" }, { fraicheur: "error" },
  ])("masque les rapports pendant la synchronisation %j", (state) => {
    contexte.data = { ...contexte.data, ...state };
    let result;
    function Capture() { result = useRapports(); return null; }
    renderToStaticMarkup(<Capture />);
    expect(result.etatRapport).not.toBe("valid");
    expect(result.totaux).toBeUndefined();
    for (const page of [<Dashboard />, <Balance />, <GrandLivre />]) {
      const html = markup(page);
      expect(html).toContain(`role="${result.etatRapport === "loading" ? "status" : "alert"}"`);
      expect(html).not.toContain("Imprimer");
      expect(html).not.toContain("3 220,00");
    }
  });

  it("isole une TVA non configurée et rétablit les rapports après synchronisation", () => {
    contexte.data = { ...contexte.data, ecritures: [],
      comptes: comptesReference.filter((c) => c.numeroCompte !== "4455") };
    let result;
    function Capture() { result = useRapports(); return null; }
    renderToStaticMarkup(<Capture />);
    expect(result.etatRapport).toBe("valid");
    expect(result.tva).toBeNull();
    expect(result.erreurTva).toContain("requis");
    expect(markup(<Dashboard />)).toContain("TVA indisponible");
    expect(markup(<Balance />)).toContain("Imprimer");
    contexte.data = { ...contexte.data, ...data() };
    renderToStaticMarkup(<Capture />);
    expect(result.etatRapport).toBe("valid");
    expect(result.totaux.debitCentimes).toBe(322000);
    expect(result.erreurTva).toBeNull();
    contexte.data = { ...contexte.data, ecritures: [reversalOf(ecrituresReference[2], "7", "2026-12-02")] };
    renderToStaticMarkup(<Capture />);
    expect(result.etatRapport).toBe("invalid");
    expect(result.tva).toBeUndefined();
  });

  it.each([Number.MAX_SAFE_INTEGER, NaN])("récupère localement les totaux invalides %s et garde la correction du brouillon", (amount) => {
    const draft = { ...structuredClone(ecrituresReference[2]), id: "broken", validatedAt: null, numeroEcriture: null };
    draft.lignes[0].debitCentimes = amount;
    draft.lignes[1].debitCentimes = 1;
    contexte.data = { ...contexte.data, ecritures: [...ecrituresReference, draft] };
    const list = markup(<ListeEcritures />);
    expect(list).toContain("Totaux indisponibles");
    expect(list).toContain("Modifier le brouillon broken");
    expect(list).toContain("1 200,00");
    const detail = markup(<EntryDetail entry={draft} fermer={() => {}} />);
    expect(detail).toContain("Totaux indisponibles");
    expect(detail).toContain("Modifier l’écriture");
    expect(detail).toContain("Supprimer");
    expect(detail).not.toContain("0,00 DH");
  });
});
