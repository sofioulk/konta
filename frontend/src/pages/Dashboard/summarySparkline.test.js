import { describe, expect, it } from "vitest";
import { calculerRapports } from "@/hooks/useRapports";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";
import { mouvementsQuotidiens } from "@/domain/selectors";
import { summarySeries, summarySparklineGeometry, summaryDayAtPointer } from "./summarySparkline";

const report = (entries, month = "2026-12") => calculerRapports({
  comptes: comptesReference, journaux: journauxDemo, ecritures: entries,
}, { debut: `${month}-01`, fin: `${month}-${month === "2026-12" ? "31" : "30"}` }, month, "u1");

describe("dashboard accounting sparklines", () => {
  it("matches all three dashboard totals using only validated period entries", () => {
    const draft = { ...ecrituresReference[2], id: "draft", numeroEcriture: null,
      validatedAt: null, dateEcriture: "2026-12-07", datePiece: null, referencePiece: null };
    const d = report([...ecrituresReference, draft]);
    const series = summarySeries(d.mouvements, d.entries);
    expect(series.at(-1)).toMatchObject({
      debitCentimes: d.totaux.debitCentimes,
      creditCentimes: d.totaux.creditCentimes,
      count: d.entries.length,
    });
    expect(series.find((point) => point.date === "2026-12-07").hasMovement).toBe(false);
    for (const metric of ["debitCentimes", "creditCentimes", "count"])
      expect(summarySparklineGeometry(series, metric, "2026-12-15").total).toBe(series.at(-1)[metric]);
  });

  it("plots discrete calendar steps and the same monetary scale for debit and credit", () => {
    const d = report(ecrituresReference);
    const series = summarySeries(d.mouvements, d.entries);
    const debit = summarySparklineGeometry(series, "debitCentimes", "2026-12-15");
    const credit = summarySparklineGeometry(series, "creditCentimes", "2026-12-15");
    expect(debit.recordedPath).toMatch(/^M0 30(?: H[\d.]+ V[\d.]+)+ H[\d.]+$/);
    expect(debit.recordedPath).not.toMatch(/[CQ]/);
    expect(debit.recordedPath).toBe(credit.recordedPath);
    expect(debit.points.find((point) => point.date === "2026-12-15").value).toBe(d.totaux.debitCentimes);
    expect(credit.points.find((point) => point.date === "2026-12-15").value).toBe(d.totaux.creditCentimes);
  });

  it("derives credit separately when supplied amounts differ", () => {
    const entries = [{ dateEcriture: "2026-12-05", lignes: [
      { debitCentimes: 10000, creditCentimes: 0 },
      { debitCentimes: 0, creditCentimes: 8000 },
    ] }];
    const series = summarySeries(mouvementsQuotidiens(entries, "2026-12"), entries);
    expect(series.at(-1)).toMatchObject({ debitCentimes: 10000, creditCentimes: 8000, count: 1 });
    const debit = summarySparklineGeometry(series, "debitCentimes", "2026-12-31");
    const credit = summarySparklineGeometry(series, "creditCentimes", "2026-12-31");
    expect(debit.recordedPath).not.toBe(credit.recordedPath);
    expect(debit.points[4].y).toBeLessThan(credit.points[4].y);
  });

  it.each(["2026-02", "2027-02", "2026-04", "2026-12"])
  ("uses the actual calendar width for %s", (month) => {
    const series = summarySeries(mouvementsQuotidiens([], month), []);
    const chart = summarySparklineGeometry(series, "count", `${month}-31`);
    expect(chart.dayCount).toBe(series.length);
    expect(chart.points[0].x).toBe(0);
    expect(chart.points.at(-1).x).toBe(120);
    expect(chart.total).toBe(0);
    expect(chart.futurePath).toBe("");
  });

  it("stops at today and preserves only actual future-dated movements", () => {
    const entries = [5, 20].map((day, index) => ({
      dateEcriture: `2026-12-${String(day).padStart(2, "0")}`, lignes: [
        { debitCentimes: 10000 * (index + 1), creditCentimes: 0 },
        { debitCentimes: 0, creditCentimes: 10000 * (index + 1) },
      ],
    }));
    const series = summarySeries(mouvementsQuotidiens(entries, "2026-12"), entries);
    const chart = summarySparklineGeometry(series, "debitCentimes", "2026-12-15");
    expect(chart.recordedPath.endsWith(" H56")).toBe(true);
    expect(chart.futurePath).toContain(" H76");
    expect(chart.points.at(-1)).toMatchObject({ date: "2026-12-20", value: 30000, future: true });
    expect(chart.points.some((point) => point.date === "2026-12-18")).toBe(false);
    expect(summaryDayAtPointer(chart, 76)).toBe(chart.points.length - 1);
    expect(summaryDayAtPointer(chart, 68)).toBe(-1);
    expect(chart.total).toBe(30000);
  });

  it("handles empty periods, isolated zero movements and large centime totals", () => {
    const empty = summarySparklineGeometry(summarySeries(mouvementsQuotidiens([], "2026-12"), []),
      "debitCentimes", "2026-12-15");
    expect(empty.hasMovement).toBe(false);
    expect(empty.recordedArea).toBe("");
    expect(empty.futurePath).toBe("");
    const entries = [{ dateEcriture: "2026-12-15", lignes: [
      { debitCentimes: Number.MAX_SAFE_INTEGER, creditCentimes: 0 },
      { debitCentimes: 0, creditCentimes: Number.MAX_SAFE_INTEGER },
    ] }];
    const series = summarySeries(mouvementsQuotidiens(entries, "2026-12"), entries);
    const chart = summarySparklineGeometry(series, "debitCentimes", "2026-12-15");
    expect(chart.total).toBe(Number.MAX_SAFE_INTEGER);
    expect(chart.points[14].y).toBe(4);
  });

  it("includes a validated reversal on its accounting date without changing totals", () => {
    const original = ecrituresReference[2];
    const reversal = { ...original, id: "reversal", dateEcriture: "2026-12-20",
      datePiece: "2026-12-20", validatedAt: "2026-12-20T12:00:00Z",
      numeroEcriture: 2, contrepassationDeId: original.id,
      lignes: original.lignes.map((line, index) => ({ ...line, id: `reverse-${index}`,
        debitCentimes: line.creditCentimes, creditCentimes: line.debitCentimes })),
    };
    const d = report([original, reversal]);
    const series = summarySeries(d.mouvements, d.entries);
    expect(series.at(-1)).toMatchObject({
      debitCentimes: d.totaux.debitCentimes,
      creditCentimes: d.totaux.creditCentimes,
      count: 2,
    });
    const chart = summarySparklineGeometry(series, "debitCentimes", "2026-12-15");
    expect(chart.hasFutureMovements).toBe(true);
    expect(chart.points.at(-1).date).toBe("2026-12-20");
    expect(chart.points.at(-1).value).toBe(d.totaux.debitCentimes);
  });
});
