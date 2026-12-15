import { describe, expect, it } from "vitest";
import { movementsChartGeometry, movementDayAtPointer } from "./movementsChartGeometry";
import { mouvementsQuotidiens } from "@/domain/selectors";
import { calculerRapports } from "@/hooks/useRapports";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";

const days = (month, amounts) => mouvementsQuotidiens(amounts.map(([day, amount]) => ({
  dateEcriture: `${month}-${String(day).padStart(2, "0")}`,
  lignes: [{ debitCentimes: amount, creditCentimes: 0 }],
})), month);
const geometry = (data, mode = "cumulative", today = "2027-01-01", width = 600) =>
  movementsChartGeometry(data, width, mode, today);

describe("debit chart geometry", () => {
  it.each(["cumulative", "daily"])("matches the period totals and validated accounting dates in %s mode", (mode) => {
    const original = ecrituresReference[2];
    const reversal = { ...original, id: "20", dateEcriture: "2026-12-20", datePiece: "2026-12-20",
      numeroEcriture: 2, contrepassationDeId: original.id,
      lignes: original.lignes.map((line, i) => ({ ...line, id: `20${i}`, debitCentimes: line.creditCentimes, creditCentimes: line.debitCentimes })),
    };
    const draft = { ...original, id: "21", validatedAt: null, numeroEcriture: null };
    const sameDate = { ...ecrituresReference[3], dateEcriture: original.dateEcriture };
    const entries = ecrituresReference.map((entry) => entry.id === sameDate.id ? sameDate : entry);
    const report = calculerRapports({ comptes: comptesReference, journaux: journauxDemo,
      ecritures: [...entries, reversal, draft] }, { debut: "2026-12-01", fin: "2026-12-31" }, "2026-12", "u1");
    const chart = geometry(report.mouvements, mode, "2026-12-15");
    expect(chart.total).toBe(report.totaux.debitCentimes);
    expect(chart.points.at(-1).cumulCentimes).toBe(report.totaux.debitCentimes);
    expect(chart.points.reduce((sum, point) => sum + point.jourCentimes, 0)).toBe(chart.total);
    expect(chart.points.find((point) => point.date === "2026-12-01").jourCentimes).toBe(240000);
    expect(chart.points.find((point) => point.date === "2026-12-20").jourCentimes).toBe(120000);
    expect(chart.hasFutureMovements).toBe(true);
  });
  it("starts at zero and changes the cumulative step only on days with recorded debits", () => {
    const chart = geometry(days("2026-12", [[3, 10000], [3, 20000], [10, 5000]]));
    expect(chart.path.startsWith(`M${chart.startX} ${chart.bottom}`)).toBe(true);
    expect(chart.path.match(/ V/g)).toHaveLength(2);
    expect(chart.path).not.toMatch(/[CQ]/);
    expect(chart.points[1].cumulCentimes).toBe(0);
    expect(chart.points[2].cumulCentimes).toBe(30000);
    expect(chart.points[8].cumulCentimes).toBe(30000);
    expect(chart.points.at(-1).cumulCentimes).toBe(35000);
  });
  it("uses separate rounded, zero-based scales for cumulative and daily values", () => {
    const data = days("2026-12", [[1, 2500000], [2, 2500000], [3, 2500000], [4, 2500000]]);
    const cumulative = geometry(data), daily = geometry(data, "daily");
    expect(cumulative.ticks.map((tick) => tick.value)).toEqual([0, 2500000, 5000000, 7500000, 10000000]);
    expect(cumulative.ticks[1].label).toBe("25 000");
    expect(daily.ticks.at(-1).value).toBeLessThan(cumulative.ticks.at(-1).value);
    for (const chart of [cumulative, daily]) {
      expect(chart.ticks[0].value).toBe(0);
      chart.ticks.slice(1).forEach((tick, i) => expect(tick.value - chart.ticks[i].value).toBe(chart.step));
    }
  });
  it("uses additional card height for the plotted values while retaining the same accounting series", () => {
    const data = days("2026-12", [[3, 10000], [10, 5000]]);
    const compact = movementsChartGeometry(data, 600, "cumulative", "2027-01-01");
    const expanded = movementsChartGeometry(data, 600, "cumulative", "2027-01-01", 300);
    expect(expanded.bottom).toBe(248);
    expect(expanded.bottom - expanded.top).toBeGreaterThan(compact.bottom - compact.top);
    expect(expanded.points.map((point) => point.cumulCentimes)).toEqual(compact.points.map((point) => point.cumulCentimes));
    expect(expanded.points.map((point) => point.x)).toEqual(compact.points.map((point) => point.x));
    expect(expanded.points.at(-1).y).toBeLessThan(expanded.bottom);
  });
  it.each([["2026-02", 28], ["2028-02", 29], ["2026-04", 30], ["2026-12", 31]])("uses calendar dates for %s (%s days)", (month, count) => {
    const chart = geometry(days(month, [[1, 100], [count, 200]]), "cumulative", "2030-01-01");
    expect(chart.points).toHaveLength(count);
    expect(chart.xTicks[0].label).toBe(`01/${month.slice(5)}`);
    expect(chart.xTicks.at(-1).label).toBe(`${count}/${month.slice(5)}`);
    expect(chart.points[1].x - chart.points[0].x).toBeCloseTo((chart.endX - chart.startX) / (count - 1));
    expect(chart.lastX).toBe(chart.endX);
  });
  it.each([180, 260, 360, 600, 960])("avoids date tick overlap at width %s", (width) => {
    const chart = geometry(days("2026-12", [[1, 100]]), "cumulative", "2027-01-01", width);
    for (let i = 1; i < chart.xTicks.length; i++) expect(chart.xTicks[i].x - chart.xTicks[i - 1].x).toBeGreaterThanOrEqual(52);
  });
  it.each(["cumulative", "daily"])("keeps elapsed zero days, omits unrecorded future days, and retains validated future values in %s", (mode) => {
    const data = days("2026-12", [[5, 10000], [20, 5000]]);
    const chart = geometry(data, mode, "2026-12-15");
    expect(chart.points).toHaveLength(16);
    expect(chart.points.find((point) => point.date === "2026-12-06").jourCentimes).toBe(0);
    expect(chart.points.some((point) => point.date === "2026-12-16")).toBe(false);
    expect(chart.points.at(-1)).toMatchObject({ date: "2026-12-20", future: true, cumulCentimes: 15000 });
    expect(chart.lastX).toBe(chart.points.at(-1).x);
    expect(chart.lastX).toBeLessThan(chart.endX);
    const missingDayX = chart.startX + (chart.endX - chart.startX) * 16 / 30;
    expect(movementDayAtPointer(chart, missingDayX)).toBe(-1);
    expect(movementDayAtPointer(chart, chart.points.at(-1).x)).toBe(15);
  });
  it("stops an ongoing period today and a future period at its last recorded day", () => {
    const data = days("2026-12", [[5, 10000]]);
    const current = geometry(data, "cumulative", "2026-12-15");
    expect(current.lastX).toBe(current.recordedX);
    expect(current.hasFutureMovements).toBe(false);
    const future = geometry(data, "cumulative", "2026-11-15");
    expect(future.points).toHaveLength(1);
    expect(future.currentBoundary).toBe(false);
    expect(future.recordedX).toBe(future.startX);
    expect(future.lastX).toBe(future.points[0].x);
  });
  it.each([{ amounts: [] }, { amounts: [[1, 1]] }, { amounts: [[15, Number.MAX_SAFE_INTEGER]] }])("handles empty, single-cent and very large amounts (%j)", ({ amounts }) => {
    for (const mode of ["cumulative", "daily"]) {
      const chart = geometry(days("2026-12", amounts), mode);
      expect(chart.hasEntries).toBe(amounts.length > 0);
      for (const point of chart.points) {
        expect(Number.isFinite(point.y)).toBe(true);
        expect(point.y).toBeGreaterThanOrEqual(chart.top);
        expect(point.y).toBeLessThanOrEqual(chart.bottom);
      }
      expect(chart.path).not.toMatch(/NaN|Infinity/);
    }
  });
  it("handles an absent series without invalid coordinates", () => {
    const chart = geometry([]);
    expect(chart.points).toEqual([]);
    expect(chart.hasEntries).toBe(false);
    expect(movementDayAtPointer(chart, 100)).toBe(-1);
    expect(chart.path).not.toContain("NaN");
  });
});
