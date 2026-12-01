import { describe, expect, it } from "vitest";
import { preparerFlux, totaliserSaisie } from "./flow";
import { comptesDemo, ecrituresDemo } from "@/services/mock/demoData";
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
