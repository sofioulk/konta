import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NumberTicker } from "@/components/motion/NumberTicker";
import { useReducedMotion } from "@/hooks/useReducedMotion";
vi.mock("react", async (original) => ({
  ...await original(), useEffect: vi.fn(), useState: vi.fn(),
}));
vi.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: vi.fn(() => false) }));
import {
  comptesDemo,
  ecrituresDemo,
  journauxDemo,
} from "@/test/fixtures/accounting";
import { validerEcriture, verifierIntegrite } from "./entryValidation";
import { calculerGrandLivre } from "./ledger";
import { calculerBalance } from "./balance";
import { calculerTva } from "./tva";
import {
  dhToCentimes,
  parseMoneyInput,
  formatMoney,
  additionnerCentimes,
} from "@/utils/money";
import { dateValide } from "@/utils/dates";
import { periodeVersBornes } from "@/context/PeriodContext";
import { dansPeriode, ecrituresValidees, indexerUtilisationComptes, libelleRechercheEcriture, mouvementsQuotidiens, utilisationCompte } from "./selectors";
const p = { debut: "2026-11-01", fin: "2026-11-30" },
  entry = () => structuredClone(ecrituresDemo[0]),
  validate = (e) =>
    validerEcriture(e, comptesDemo, journauxDemo);
it.each([Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 123456, -123456, 0])(
  "anime %s en centimes sûrs et termine sur le montant exact", (value) => {
    let effect, frame, shown = 0;
    const values = [];
    const cancel = vi.fn();
    vi.mocked(React.useEffect).mockImplementation((callback) => { effect = callback; });
    vi.mocked(React.useState).mockImplementation(() => [shown, (amount) => {
      values.push(amount); shown = amount;
    }]);
    vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (callback) => { frame = callback; return 1; });
    vi.stubGlobal("cancelAnimationFrame", cancel);
    try {
      renderToStaticMarkup(<NumberTicker value={value} format={formatMoney} />);
      const cleanup = effect();
      for (let time = 0; time <= 1400; time += 20) frame(time);
      expect(values.every(Number.isSafeInteger)).toBe(true);
      expect(values[0] === 0).toBe(true);
      expect(values.at(-1)).toBe(value);
      expect(values.every((amount) => amount >= Math.min(0, value) && amount <= Math.max(0, value))).toBe(true);
      expect(values.every((amount, index) => index === 0 ||
        (value >= 0 ? amount >= values[index - 1] : amount <= values[index - 1]))).toBe(true);
      expect(renderToStaticMarkup(<NumberTicker value={value} format={formatMoney} />)).toBe(
        `<span class="number-ticker-screen">${formatMoney(value)}</span><span class="number-ticker-print" aria-hidden="true">${formatMoney(value)}</span>`,
      );
      cleanup();
      expect(cancel).toHaveBeenCalledWith(1);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  },
);
it.each([[1000, -500], [Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER], [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]])(
  "reprend le montant affiché pendant une transition de %s vers %s", (first, next) => {
    let effect, frame, shown = 0;
    const displayed = { current: 0 }, values = [], cancel = vi.fn();
    vi.spyOn(React, "useRef").mockReturnValue(displayed);
    vi.mocked(React.useEffect).mockImplementation((callback) => { effect = callback; });
    vi.mocked(React.useState).mockImplementation(() => [shown, (amount) => {
      shown = amount; values.push(amount);
    }]);
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (callback) => { frame = callback; return 1; });
    vi.stubGlobal("cancelAnimationFrame", cancel);
    try {
      renderToStaticMarkup(<NumberTicker value={first} />);
      const cleanup = effect();
      frame(700);
      const previous = shown;
      cleanup();
      now.mockReturnValue(700);
      const html = renderToStaticMarkup(<NumberTicker value={next} />);
      expect(html).toContain(`<span class="number-ticker-print" aria-hidden="true">${next}</span>`);
      values.length = 0;
      const stop = effect();
      for (let time = 700; time <= 2100; time += 20) frame(time);
      expect(values[0]).toBe(previous);
      expect(values.at(-1)).toBe(next);
      expect(values.every(Number.isSafeInteger)).toBe(true);
      expect(values.every((amount) => amount >= Math.min(previous, next) && amount <= Math.max(previous, next))).toBe(true);
      expect(values.every((amount, index) => index === 0 ||
        (next >= previous ? amount >= values[index - 1] : amount <= values[index - 1]))).toBe(true);
      stop();
      expect(cancel).toHaveBeenCalledTimes(2);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  },
);
it.each([123456, -123456, 0])("affiche immédiatement %s sans animation en mouvement réduit", (value) => {
  let effect;
  const request = vi.fn();
  vi.mocked(useReducedMotion).mockReturnValue(true);
  vi.mocked(React.useEffect).mockImplementation((callback) => { effect = callback; });
  vi.mocked(React.useState).mockImplementation((initial) => [initial, vi.fn()]);
  vi.stubGlobal("requestAnimationFrame", request);
  try {
    expect(renderToStaticMarkup(<NumberTicker value={value} format={formatMoney} />)).toBe(
      `<span class="number-ticker-screen">${formatMoney(value)}</span><span class="number-ticker-print" aria-hidden="true">${formatMoney(value)}</span>`,
    );
    expect(effect()).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  } finally {
    vi.mocked(useReducedMotion).mockReturnValue(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
describe("saisie et précision", () => {
  it.each([
    ["", "Le libellé est obligatoire."],
    [" \t\n ", "Le libellé est obligatoire."],
    ["Libellé valide", null],
    ["a".repeat(255), null],
    ["a".repeat(256), "Le libellé ne doit pas dépasser 255 caractères."],
    ["😀".repeat(255), null],
    ["😀".repeat(256), "Le libellé ne doit pas dépasser 255 caractères."],
    ["a".repeat(254) + "😀", null],
    ["a".repeat(255) + "😀", "Le libellé ne doit pas dépasser 255 caractères."],
    ["e\u0301".repeat(127) + "a", null],
    ["e\u0301".repeat(128), "Le libellé ne doit pas dépasser 255 caractères."],
  ])("valide le libellé %j en caractères Unicode", (label, message) => {
    const e = entry();
    e.libelleEcriture = label;
    expect(validate(e).filter((error) => error.champ === "libelleEcriture")).toEqual(
      message ? [{ champ: "libelleEcriture", message }] : [],
    );
  });
  it.each([
    ["a".repeat(255), false],
    ["é".repeat(255), false],
    ["😀".repeat(255), false],
    ["a".repeat(254) + "😀", false],
    ["a".repeat(256), true],
    ["é".repeat(256), true],
    ["😀".repeat(256), true],
    ["a".repeat(255) + "😀", true],
  ])("valide la référence de pièce %j à la limite Unicode", (reference, invalid) => {
    const e = entry();
    e.referencePiece = reference;
    expect(validate(e).some((error) => error.champ === "referencePiece")).toBe(invalid);
    expect(verifierIntegrite([e], comptesDemo, journauxDemo, "2026-11-30", "u1").length > 0)
      .toBe(invalid);
  });
  it.each(["abc", "1,234", "-5", "Infinity", "90071992547410"])(
    "refuse le montant %s sans casser la saisie",
    (v) => expect(parseMoneyInput(v)).toBeNull(),
  );
  it.each([
    ["1 200,10", 120010],
    ["0,01", 1],
    ["10.2", 1020],
  ])("convertit %s en centimes", (v, n) =>
    expect(dhToCentimes(String(v))).toBe(n),
  );
  it("additionne exactement 0,10 et 0,20 DH", () =>
    expect(formatMoney(dhToCentimes("0,10") + dhToCentimes("0,20"))).toBe(
      "0,30 DH",
    ));
  it.each(["2026-02-30", "2026-13-01", "2026-11-31", "2026-1-01", ""])(
    "refuse la date %s",
    (date) => expect(dateValide(date)).toBe(false),
  );
  it("accepte le 29 février bissextile", () =>
    expect(dateValide("2024-02-29")).toBe(true));
  it("borne les années et atteint les mois des autres années", () => {
    expect(dateValide("1899-12-31")).toBe(false);
    expect(dateValide("1900-01-01")).toBe(true);
    expect(dateValide("2099-12-31")).toBe(true);
    expect(dateValide("2100-01-01")).toBe(false);
    expect(periodeVersBornes("2024-02")).toEqual({
      debut: "2024-02-01",
      fin: "2024-02-29",
    });
  });
  it("autorise une référence de pièce répétée sur des brouillons", () => {
    const e = entry();
    e.id = "new";
    e.referencePiece = "PIECE-001";
    expect(validate(e).some((x) => x.champ === "referencePiece")).toBe(false);
  });
  it("autorise une pièce absente mais exige un libellé", () => {
    const e = entry();
    e.referencePiece = null;
    e.datePiece = null;
    expect(validate(e).some((x) => ["referencePiece", "datePiece"].includes(x.champ))).toBe(false);
    e.libelleEcriture = " ";
    expect(validate(e).some((x) => x.champ === "libelleEcriture")).toBe(true);
  });
  it("refuse un journal inconnu", () => {
    const e = entry();
    e.journalId = "unknown";
    expect(validate(e).some((x) => x.champ === "journalId")).toBe(true);
  });
  it("refuse une ligne unique", () => {
    const e = entry();
    e.lignes = e.lignes.slice(0, 1);
    expect(validate(e).some((x) => x.champ === "lignes")).toBe(true);
  });
  it.each([
    [-1, 0],
    [1.5, 0],
    [100, 100],
    [0, 0],
    [NaN, 0],
    [Number.MAX_SAFE_INTEGER + 1, 0],
  ])("refuse la ligne %s / %s", (debit, credit) => {
    const e = entry();
    e.lignes[0].debitCentimes = debit;
    e.lignes[0].creditCentimes = credit;
    expect(validate(e).length).toBeGreaterThan(0);
  });
  it("refuse un compte inconnu", () => {
    const e = entry();
    e.lignes[0].compteId = "missing";
    expect(validate(e).some((x) => x.champ === "lignes.0.compteId")).toBe(true);
  });
});
describe("rapports sans perte de lignes", () => {
  it("recherche une écriture même sans numéro définitif ni pièce", () => {
    expect(libelleRechercheEcriture({ id: "9", numeroEcriture: null, validatedAt: null,
      referencePiece: null, libelleEcriture: "Brouillon" })).toBe("Brouillon · ID 9 · Brouillon");
    expect(libelleRechercheEcriture({ id: "10", numeroEcriture: null, validatedAt: null,
      referencePiece: null, libelleEcriture: "" })).toBe("Brouillon · ID 10");
  });
  it("ordonne deux écritures de même date par ID canonique sans référence", () => {
    const first = { ...entry(), id: "9", referencePiece: null };
    const second = { ...entry(), id: "10", referencePiece: null };
    expect(dansPeriode([second, first], p).map((e) => e.id)).toEqual(["9", "10"]);
    expect(calculerGrandLivre(comptesDemo[0], [second, first], p).lignes).toHaveLength(2);
  });
  it("écarte les brouillons des soldes, mouvements et TVA, mais pas de la protection des comptes", () => {
    const draft = { ...entry(), id: "8", validatedAt: null, dateEcriture: "2026-10-31" };
    const original = { ...entry(), id: "9", contrepassationParId: "10" };
    const reversal = { ...entry(), id: "10", contrepassationDeId: "9" };
    const entries = [draft, original, reversal];
    expect(ecrituresValidees(entries, p).map((e) => e.id)).toEqual(["9", "10"]);
    expect(calculerGrandLivre(comptesDemo[0], entries, p)).toMatchObject({
      soldeOuvertureCentimes: 0, soldeClotureCentimes: 240000,
    });
    expect(calculerBalance(comptesDemo, entries, p, journauxDemo).totalDebitCentimes).toBe(240000);
    expect(calculerTva(comptesDemo, entries, p).tvaCollecteeCentimes).toBe(40000);
    expect(utilisationCompte(comptesDemo[0], [draft]).lignes).toBe(1);
  });
  it("indexe la protection des comptes comme la vérification individuelle", () => {
    const draft = { ...entry(), id: "draft", validatedAt: null,
      lignes: [entry().lignes[0], entry().lignes[0]] };
    const validated = entry();
    const accounts = [...comptesDemo, { id: "unused", numeroCompte: "2222" }];
    const entries = [draft, validated, {
      ...entry(), id: "orphan", validatedAt: null,
      lignes: [{ compteId: "missing" }],
    }];
    const indexed = indexerUtilisationComptes(accounts, entries);
    for (const account of accounts)
      expect(indexed.get(account.id)).toEqual(utilisationCompte(account, entries));
    expect(indexed.get("c3421")).toMatchObject({ lignes: 3, valide: true });
    expect(indexed.get("c4455")).toMatchObject({ racineTva: true, suppressionVerrouillee: true });
    expect(indexed.get("unused")).toMatchObject({ lignes: 0, suppressionVerrouillee: false });
  });
  it("conserve deux mouvements opposés du même compte", () => {
    const e = entry();
    e.lignes = [
      {
        id: "a",
        compteId: "c3421",
        debitCentimes: 100,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "b",
        compteId: "c3421",
        debitCentimes: 0,
        creditCentimes: 100,
        ordre: 2,
      },
    ];
    const gl = calculerGrandLivre(comptesDemo[0], [e], p);
    expect(gl.lignes.map((l) => l.soldeCentimes)).toEqual([100, 0]);
    expect(gl.soldeClotureCentimes).toBe(0);
  });
  it("reporte un solde initial et exclut les mouvements futurs", () => {
    const old = entry();
    old.dateEcriture = "2026-10-31";
    const future = entry();
    future.dateEcriture = "2026-12-01";
    const gl = calculerGrandLivre(
      comptesDemo[0],
      [old, ...ecrituresDemo, future],
      p,
    );
    expect(gl.soldeOuvertureCentimes).toBe(120000);
    expect(gl.soldeClotureCentimes).toBe(240000);
  });
  it("calcule les mêmes soldes par compte avec une ouverture et plusieurs lignes", () => {
    const old = { ...entry(), id: "old", dateEcriture: "2026-10-31" };
    const current = { ...entry(), id: "current", lignes: [
      { ...entry().lignes[0], id: "first", debitCentimes: 100 },
      { ...entry().lignes[0], id: "second", debitCentimes: 200 },
      { ...entry().lignes[1], id: "third", creditCentimes: 300 },
    ] };
    const future = { ...entry(), id: "future", dateEcriture: "2026-12-01" };
    const result = calculerBalance(comptesDemo, [old, current, future], p, journauxDemo);
    expect(result.lignes.find((line) => line.compte.id === "c3421")).toMatchObject({
      soldeInitialCentimes: 120000,
      mouvementDebitCentimes: 300,
      mouvementCreditCentimes: 0,
      soldeDebiteurCentimes: 120300,
    });
    expect(result.lignes.find((line) => line.compte.id === "c7111")).toMatchObject({
      soldeInitialCentimes: -100000,
      mouvementDebitCentimes: 0,
      mouvementCreditCentimes: 300,
      soldeCrediteurCentimes: 100300,
    });
  });
  it("détecte deux écritures erronées qui se compensent globalement", () => {
    const a = entry(),
      b = entry();
    a.lignes[0].debitCentimes += 100;
    b.lignes[0].debitCentimes -= 100;
    const balance = calculerBalance(comptesDemo, [a, b], p, journauxDemo);
    expect(balance.totalDebitCentimes).toBe(balance.totalCreditCentimes);
    expect(balance.equilibree).toBe(false);
    expect(balance.ecrituresDesequilibrees).toHaveLength(2);
  });
  it("refuse de déclarer équilibrées des références comptables orphelines", () => {
    const orphanAccount = entry();
    orphanAccount.lignes[0].compteId = "missing";
    const orphanJournal = entry();
    orphanJournal.journalId = "missing";
    expect(
      calculerBalance(comptesDemo, [orphanAccount], p, journauxDemo).equilibree,
    ).toBe(false);
    expect(
      calculerBalance(comptesDemo, [orphanJournal], p, journauxDemo).equilibree,
    ).toBe(false);
  });
  it("signale une somme hors de la plage sûre", () => {
    expect(() => additionnerCentimes(Number.MAX_SAFE_INTEGER, 1)).toThrow();
  });
  it("refuse une configuration TVA sans les deux comptes", () => {
    expect(() =>
      calculerTva(
        comptesDemo.filter((compte) => compte.numeroCompte !== "4455"),
        ecrituresDemo,
        p,
      ),
    ).toThrow("4455");
  });
  it("calcule un crédit de TVA et les extournes", () => {
    const e = entry();
    e.lignes = [
      {
        id: "x",
        compteId: "c4455",
        debitCentimes: 5000,
        creditCentimes: 0,
        ordre: 1,
      },
      {
        id: "y",
        compteId: "c3455",
        debitCentimes: 0,
        creditCentimes: 2000,
        ordre: 2,
      },
    ];
    expect(calculerTva(comptesDemo, [e], p)).toMatchObject({
      montantNetCentimes: -3000,
      aPayerCentimes: 0,
      creditCentimes: 3000,
    });
  });
  it("adapte le graphique aux mois et calcule le cumul", () => {
    expect(mouvementsQuotidiens([], "2026-02")).toHaveLength(28);
    const m = mouvementsQuotidiens(ecrituresDemo, "2026-11");
    expect(m.at(-1)?.cumulCentimes).toBe(180000);
    expect(m[4].jourCentimes).toBe(120000);
    expect(
      dansPeriode(ecrituresDemo, { debut: "2026-10-01", fin: "2026-10-31" }),
    ).toEqual([]);
  });
});
