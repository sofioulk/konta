import { describe, expect, it } from "vitest";
import {
  comptesDemo,
  ecrituresDemo,
  journauxDemo,
} from "@/services/mock/demoData";
import { formatMoney } from "@/utils/money";
import { validerEcriture } from "./entryValidation";
import { calculerGrandLivre } from "./ledger";
import { calculerBalance } from "./balance";
import { calculerTva } from "./tva";
const p = { debut: "2026-11-01", fin: "2026-11-30" };
describe("domaine comptable", () => {
  it("formate les montants en DH", () =>
    expect(formatMoney(180000)).toBe("1 800,00 DH"));
  it("valide les écritures de démonstration", () =>
    expect(
      validerEcriture(
        ecrituresDemo[0],
        ecrituresDemo,
        comptesDemo,
        journauxDemo,
      ),
    ).toEqual([]));
  it("calcule le grand livre fournisseurs à 600 DH créditeur", () => {
    const c = comptesDemo.find((x) => x.numeroCompte === "4411");
    expect(calculerGrandLivre(c, ecrituresDemo, p).soldeClotureCentimes).toBe(
      -60000,
    );
  });
  it("produit une balance équilibrée à 1 800 DH", () => {
    const b = calculerBalance(comptesDemo, ecrituresDemo, p, journauxDemo);
    expect(b.totalDebitCentimes).toBe(180000);
    expect(b.totalCreditCentimes).toBe(180000);
    expect(b.equilibree).toBe(true);
  });
  it("calcule TVA 200 / 100 / net 100", () =>
    expect(calculerTva(comptesDemo, ecrituresDemo, p)).toMatchObject({
      tvaCollecteeCentimes: 20000,
      tvaDeductibleCentimes: 10000,
      montantNetCentimes: 10000,
      aPayerCentimes: 10000,
      creditCentimes: 0,
    }));
  it("calcule les journaux AC 600 et VE 1200", () => {
    const total = (id) =>
      ecrituresDemo
        .filter((e) => e.journalId === id)
        .reduce(
          (s, e) => s + e.lignes.reduce((x, l) => x + l.debitCentimes, 0),
          0,
        );
    expect(total("jAC")).toBe(60000);
    expect(total("jVE")).toBe(120000);
  });
});
