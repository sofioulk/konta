import { describe, expect, it } from "vitest";
import { preparerFlux, totaliserSaisie } from "./flow";
import { comptesDemo, ecrituresDemo } from "@/test/fixtures/accounting";
import { dhToCentimes, formatMoney, parseMoneyInput } from "@/utils/money";
import { dateValide, joursDansMois, formatDate } from "@/utils/dates";
import { typePourNumero, typesCompte, utilisationCompte, activiteJournauxValidee, filtrerEcritures, identificationEcriture, numeroDefinitif, statutEcriture, contrepassationDirecte } from "./selectors";
import { changerMontant, validerEcriture } from "./entryValidation";
describe("synthèse de saisie", () => {
  it("garde les totaux exacts et les véritables comptes du flux", () => {
    expect(totaliserSaisie(ecrituresDemo[0].lignes)).toEqual({
      debitCentimes: 120000,
      creditCentimes: 120000,
      invalide: false,
    });
    const flux = preparerFlux(ecrituresDemo[0].lignes, comptesDemo);
    expect(flux.deb.map((n) => n.numero)).toEqual(["3421"]);
    expect(flux.cre.map((n) => n.numero)).toEqual(["7111", "4455"]);
    expect(flux.totalCentimes).toBe(120000);
  });
  it("détecte un cumul qui dépasse la limite entière avant de l’afficher", () => {
    const l = ecrituresDemo[0].lignes[0];
    const total = totaliserSaisie([
      { ...l, debitCentimes: Number.MAX_SAFE_INTEGER },
      { ...l, debitCentimes: 1 },
    ]);
    expect(total.invalide).toBe(true);
    expect(Number.isSafeInteger(total.debitCentimes)).toBe(true);
  });
  it("ne propage pas NaN dans les montants rendus", () => {
    const total = totaliserSaisie([
      { ...ecrituresDemo[0].lignes[0], debitCentimes: NaN },
    ]);
    expect(total).toEqual({
      debitCentimes: 0,
      creditCentimes: 0,
      invalide: true,
    });
  });
});
it("conserve les dates françaises en ISO pour le service", async () => {
  const { dateFrVersIso, dateValide } = await import("@/utils/dates");
  expect(dateFrVersIso("13/11/2026")).toBe("2026-11-13");
  expect(dateValide(dateFrVersIso("31/02/2026"))).toBe(false);
});
it("parse et formate les centimes sans arrondir au-delà de la limite", () => {
  expect(formatMoney(0)).toBe("0,00 DH");
  expect(formatMoney(-0)).toBe("0,00 DH");
  expect(formatMoney(1)).toBe("0,01 DH");
  expect(formatMoney(-1)).toBe("-0,01 DH");
  expect(dhToCentimes("100,25")).toBe(10025);
  expect(dhToCentimes("1 234,56")).toBe(123456);
  expect(dhToCentimes("1\u202f234,56")).toBe(123456);
  expect(() => dhToCentimes("1 2")).toThrow();
  expect(() => dhToCentimes("1, 25")).toThrow();
  expect(parseMoneyInput("1 2")).toBeNull();
  expect(dhToCentimes("90071992547409,91")).toBe(Number.MAX_SAFE_INTEGER);
  expect(formatMoney(Number.MAX_SAFE_INTEGER)).toBe("90 071 992 547 409,91 DH");
  expect(() => dhToCentimes("90071992547409,92")).toThrow();
  expect(parseMoneyInput("")).toBe(0);
  expect(parseMoneyInput("montant invalide")).toBeNull();
});
it("valide les dates et périodes calendaires sans conversion de date seule", () => {
  expect(dateValide("2024-02-29")).toBe(true);
  expect(dateValide("1900-02-29")).toBe(false);
  expect(dateValide("2026-02-29")).toBe(false);
  expect(joursDansMois("2024-02")).toBe(29);
  expect(joursDansMois("2026-02")).toBe(28);
  expect(() => joursDansMois("2026-2")).toThrow();
  expect(formatDate("2026-12-01")).toBe("01/12/2026");
});
it("dérive les huit classes comptables et refuse les numéros mal formés", () => {
  expect(typesCompte).toHaveLength(7);
  expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => typePourNumero(`${n}999`)))
    .toEqual(["Financement permanent", "Actif", "Actif", "Passif", "Trésorerie", "Charges", "Produits", "Résultats"]);
  for (const number of ["0999", "9999", "123", "12345678901", "12A4", " 2999", "2999 "])
    expect(typePourNumero(number)).toBeNull();
  expect(typePourNumero("1234567890")).toBe("Financement permanent");
});
it("protège les comptes selon toutes les lignes, la validation et les racines TVA exactes", () => {
  const account = { id: "5", numeroCompte: "2999" };
  const draft = { validatedAt: null, lignes: [{ compteId: "5" }] };
  const validated = { validatedAt: "2026-12-01T00:00:00Z", lignes: [{ compteId: "5" }] };
  expect(utilisationCompte(account, [])).toMatchObject({ lignes: 0, numeroVerrouille: false, libelleVerrouille: false, suppressionVerrouillee: false });
  expect(utilisationCompte(account, [draft])).toMatchObject({ lignes: 1, numeroVerrouille: true, libelleVerrouille: false, suppressionVerrouillee: true });
  expect(utilisationCompte(account, [draft, validated])).toMatchObject({ lignes: 2, numeroVerrouille: true, libelleVerrouille: true, suppressionVerrouillee: true });
  expect(utilisationCompte({ ...account, numeroCompte: "3455" }, [])).toMatchObject({ numeroVerrouille: true, libelleVerrouille: false, suppressionVerrouillee: true });
  expect(utilisationCompte({ ...account, numeroCompte: "34551" }, [])).toMatchObject({ numeroVerrouille: false, suppressionVerrouillee: false });
  expect(utilisationCompte({ ...account, numeroCompte: "4455" }, [validated]).libelleVerrouille).toBe(true);
});
it("compte seulement les écritures validées de la période et le débit une fois", () => {
  const journals = [{ id: "2", codeJournal: "VE" }, { id: "3", codeJournal: "OD" }];
  const entry = (id, dateEcriture, validatedAt, contrepassationDeId = null) => ({
    id, journalId: "2", dateEcriture, validatedAt, contrepassationDeId,
    lignes: [{ debitCentimes: 100, creditCentimes: 0 }, { debitCentimes: 0, creditCentimes: 100 }],
  });
  const entries = [entry("1", "2026-12-01", "validated"), entry("2", "2026-12-01", null),
    entry("3", "2026-12-01", "validated", "1"), entry("7", "2026-12-31", "validated"),
    entry("4", "2026-11-30", "validated"),
    entry("5", "2027-01-01", "validated"), entry("6", "2026-12-31", null, "1")];
  expect(activiteJournauxValidee(journals, entries, { debut: "2026-12-01", fin: "2026-12-31" }))
    .toEqual([{ journal: journals[0], nombre: 3, montantCentimes: 300 },
      { journal: journals[1], nombre: 0, montantCentimes: 0 }]);
});
const draftAccounts = [{ id: "1", numeroCompte: "3421", libelleCompte: "Clients" },
  { id: "2", numeroCompte: "7111", libelleCompte: "Ventes" }];
const draftJournals = [{ id: "3", codeJournal: "VE" }];
const draft = () => ({ id: "4", journalId: "3", dateEcriture: "2026-12-01",
  referencePiece: null, datePiece: null, libelleEcriture: "Vente",
  lignes: [{ compteId: "1", debitCentimes: 100, creditCentimes: 0 },
    { compteId: "2", debitCentimes: 0, creditCentimes: 100 }] });
it("valide un brouillon sans pièce, accepte une référence répétée et refuse les saisies invalides", () => {
  const entry = draft();
  expect(validerEcriture(entry, draftAccounts, draftJournals)).toEqual([]);
  expect(validerEcriture({ ...entry, referencePiece: "PIECE" },
    draftAccounts, draftJournals)).toEqual([]);
  expect(validerEcriture({ ...entry, lignes: [entry.lignes[0], { ...entry.lignes[1], compteId: "1" }] },
    draftAccounts, draftJournals).some((error) => error.champ === "lignes")).toBe(true);
  expect(validerEcriture({ ...entry, datePiece: "2026-02-30", libelleEcriture: " ",
    lignes: [{ ...entry.lignes[0], debitCentimes: Number.MAX_SAFE_INTEGER }, entry.lignes[1]] },
  draftAccounts, draftJournals).length).toBeGreaterThan(2);
});
it("conserve le côté positif si le côté opposé reste vide, nul ou invalide", () => {
  const debit = { debit: "100", credit: "" };
  for (const value of ["0", "", "abc"])
    expect(changerMontant(debit, "credit", value).debit).toBe("100");
  expect(changerMontant(debit, "credit", "1")).toMatchObject({ debit: "", credit: "1" });
  const credit = { debit: "", credit: "100" };
  for (const value of ["0", "", "abc"])
    expect(changerMontant(credit, "debit", value).credit).toBe("100");
  expect(changerMontant(credit, "debit", "1")).toMatchObject({ debit: "1", credit: "" });
});
it("filtre et trie deux écritures du même jour avec les champs du contrat actuel", () => {
  const first = { ...draft(), id: "4", validatedAt: null, numeroEcriture: null };
  const second = { ...draft(), id: "10", validatedAt: "2026-12-02T00:00:00Z",
    numeroEcriture: 8, referencePiece: "PIECE" };
  const outside = { ...draft(), id: "11", dateEcriture: "2026-11-30" };
  const bounds = { debut: "2026-12-01", fin: "2026-12-31" };
  expect(filtrerEcritures([first, second, outside], draftAccounts, draftJournals,
    bounds, null, "all", "").map((e) => e.id)).toEqual(["10", "4"]);
  expect(filtrerEcritures([first, second], draftAccounts, draftJournals,
    bounds, "VE", "validated", "PIECE").map((e) => e.id)).toEqual(["10"]);
  expect(filtrerEcritures([first, second], draftAccounts, draftJournals,
    bounds, null, "draft", "Clients").map((e) => e.id)).toEqual(["4"]);
});
it("affiche le numéro définitif attribué par le journal sans le recalculer", () => {
  expect(numeroDefinitif({ numeroEcriture: 1 }, { codeJournal: "VE" })).toBe("VE-000001");
  expect(numeroDefinitif({ numeroEcriture: 1234567 }, { codeJournal: "AC" })).toBe("AC-1234567");
});
it("dérive le statut de contrepassation de la relation et de sa validation", () => {
  const original = { id: "1", validatedAt: "2026-12-01T12:00:00Z", contrepassationDeId: null };
  const draft = { id: "2", validatedAt: null, contrepassationDeId: "1" };
  expect(statutEcriture(original, [])).toBe("Validée");
  expect(statutEcriture({ ...original, validatedAt: null }, [])).toBe("Brouillon");
  expect(statutEcriture(draft, [original, draft])).toBe("Brouillon de contrepassation");
  expect(statutEcriture(original, [original, draft])).toBe("Validée · contrepassation en cours");
  expect(contrepassationDirecte(original, [original, draft])).toBe(draft);
  const validated = { ...draft, validatedAt: "2026-12-02T12:00:00Z" };
  expect(statutEcriture(original, [original, validated])).toBe("Contrepassée");
  expect(statutEcriture(validated, [original, validated])).toBe("Contrepassation validée");
});
it("distinguishes identical drafts by their stable ID without assigning a definitive number", () => {
  const first = { ...draft(), id: "4", validatedAt: null, numeroEcriture: null };
  const second = { ...first, id: "10" };
  const bounds = { debut: "2026-12-01", fin: "2026-12-31" };
  expect(identificationEcriture(first, draftJournals[0])).toBe("Brouillon · ID 4");
  expect(identificationEcriture(second, draftJournals[0])).toBe("Brouillon · ID 10");
  expect(filtrerEcritures([first, second], draftAccounts, draftJournals,
    bounds, null, "draft", "ID 10").map((e) => e.id)).toEqual(["10"]);
  expect(filtrerEcritures([first, second], draftAccounts, draftJournals,
    bounds, null, "draft", "ID 4").map((e) => e.id)).toEqual(["4"]);
});
