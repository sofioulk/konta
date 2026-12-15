import { describe, expect, it } from "vitest";
import { ledgerChartGeometry, nearestLedgerPoint } from "./ledgerChartGeometry";
import { calculerGrandLivre } from "@/domain/ledger";
import { comptesReference, ecrituresReference, journauxDemo } from "@/test/fixtures/accounting";
const geometry = (values, width, dates = [], today) => ledgerChartGeometry({
  soldeOuvertureCentimes: values[0], soldeClotureCentimes: values.at(-1),
  lignes: values.slice(1).map((value, i) => ({ soldeCentimes: value,
    ecriture: { dateEcriture: dates[i] ?? "2026-12-15" } })),
}, width, "2026-12-01", "2026-12-31", today);

describe("ledger step geometry", () => {
  it.each([260, 360, 720])("matches every ledger table balance at width %s", (width) => {
    for (const account of comptesReference) {
      const ledger = calculerGrandLivre(account, ecrituresReference,
        { debut: "2026-12-01", fin: "2026-12-31" }, journauxDemo);
      const values = [ledger.soldeOuvertureCentimes, ...ledger.lignes.map((line) => line.soldeCentimes)];
      const chart = ledgerChartGeometry(ledger, width, "2026-12-01", "2026-12-31");
      expect(chart.points.map((point) => point.value)).toEqual(values);
      expect(chart.points.at(-1).value).toBe(ledger.soldeClotureCentimes);
      expect(chart.path.match(/ V/g)?.length ?? 0).toBe(ledger.lignes.length);
      expect(chart.path).not.toMatch(/[CQ]/);
      expect(chart.ticks.some((tick) => tick.value === 0)).toBe(true);
    }
  });
  it.each([[0], [250000], [-250000]])("keeps empty periods constant without invented movements (%j)", (opening) => {
    const chart = geometry([opening], 260);
    expect(chart.count).toBe(0);
    expect(chart.points).toHaveLength(1);
    expect(chart.path).toContain(` H${chart.right}`);
    expect(chart.path).not.toContain(" V");
    expect(chart.xTicks.map((tick) => tick.label)).toEqual(["01/12", "31/12"]);
  });
  it.each([
    [10000, -10000, 0, 20000], [-30000, -20000, -40000],
    [Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 0],
  ])("handles negative values, zero crossings and monetary extremes (%j)", (...values) => {
    const chart = geometry(values, 260);
    for (const point of chart.points) {
      expect(Number.isFinite(point.y)).toBe(true);
      expect(point.y).toBeGreaterThanOrEqual(28);
      expect(point.y).toBeLessThanOrEqual(164);
      if (point.value > 0) expect(point.y).toBeLessThan(chart.zero);
      if (point.value < 0) expect(point.y).toBeGreaterThan(chart.zero);
    }
  });
  it("retains all 10,000 movements and their markers in lightweight paths", () => {
    const values = Array.from({ length: 10001 }, (_, i) => (i % 11 - 5) * 10000);
    const chart = geometry(values, 360);
    expect(chart.points).toHaveLength(values.length);
    expect(chart.path.match(/ V/g)).toHaveLength(10000);
    expect(chart.markers.match(/M/g)).toHaveLength(10000);
    expect(chart.xTicks).toHaveLength(3);
    expect(chart.points.at(-1).value).toBe(values.at(-1));
  });
  it("uses elapsed calendar time and retains each balance on the same date", () => {
    const values = [0, 10000, 25000, -10000, 15000];
    const chart = geometry(values, 720, ["2026-12-05", "2026-12-06", "2026-12-16", "2026-12-16"]);
    const [opening, first, second, third, fourth] = chart.points;
    expect((third.x - second.x) / (second.x - first.x)).toBeCloseTo(10);
    expect(third.x).toBe(fourth.x);
    expect(third.dayPosition).toBe(1);
    expect(fourth.dayPosition).toBe(2);
    expect(fourth.dayCount).toBe(2);
    expect(opening.date).toBe("2026-12-01");
    expect(chart.points.map((point) => point.value)).toEqual(values);
    expect(nearestLedgerPoint(chart, third.x, third.y)).toBe(3);
    expect(nearestLedgerPoint(chart, fourth.x, fourth.y)).toBe(4);
    expect(chart.xTicks.every((tick) => /^\d{2}\/\d{2}$/.test(tick.label))).toBe(true);
  });
  it("uses rounded, equally spaced axis ticks and encloses every balance", () => {
    const chart = geometry([0, 213000, 426000, 639000, 852000], 360);
    expect(chart.step).toBe(250000);
    expect(chart.ticks.map((tick) => tick.value)).toEqual([0, 250000, 500000, 750000, 1000000]);
    expect(chart.ticks.map((tick) => tick.label)).toContain("2 500");
    for (const point of chart.points) {
      expect(point.y).toBeGreaterThanOrEqual(28);
      expect(point.y).toBeLessThanOrEqual(164);
    }
  });
  it("stops the recorded line today instead of projecting through the rest of an ongoing month", () => {
    const chart = geometry([0, 10000, -20000], 720, ["2026-12-05", "2026-12-10"], "2026-12-15");
    expect(chart.hasFutureDates).toBe(true);
    expect(chart.hasFutureMovements).toBe(false);
    expect(chart.recordedX).toBeCloseTo(chart.left + (chart.right - chart.left) * 14 / 30);
    expect(chart.lastX).toBe(chart.recordedX);
    expect(chart.lastX).toBeLessThan(chart.right);
    expect(chart.path.endsWith(` H${chart.recordedX}`)).toBe(true);
    expect(chart.points.map((point) => point.value)).toEqual([0, 10000, -20000]);
  });
  it("preserves all validated future movements and same-day balances without extending beyond the last one", () => {
    const values = [0, 10000, -20000, 30000];
    const chart = geometry(values, 720, ["2026-12-05", "2026-12-20", "2026-12-20"], "2026-12-15");
    expect(chart.hasFutureMovements).toBe(true);
    expect(chart.points.map((point) => point.value)).toEqual(values);
    expect(chart.lastX).toBe(chart.points.at(-1).x);
    expect(chart.lastX).toBeLessThan(chart.right);
    expect(chart.path.match(/ V/g)).toHaveLength(3);
    expect(chart.markers.match(/M/g)).toHaveLength(3);
    for (const point of chart.points.slice(2))
      expect(nearestLedgerPoint(chart, point.x, point.y)).toBe(point.index);
  });
  it("does not project an empty current or future month and still draws completed periods to their end", () => {
    const current = geometry([50000], 360, [], "2026-12-15");
    expect(current.lastX).toBe(current.recordedX);
    expect(current.markers).toBe("");
    const future = geometry([50000], 360, [], "2026-11-15");
    expect(future.lastX).toBe(future.left);
    expect(future.recordedX).toBe(future.left);
    expect(future.hasFutureDates).toBe(true);
    const past = geometry([50000], 360, [], "2027-01-15");
    expect(past.lastX).toBe(past.right);
    expect(past.hasFutureDates).toBe(false);
  });
  it.each([260, 360, 720, 1120])("places the future annotation only in free space at width %s", (width) => {
    for (const today of ["2026-12-01", "2026-12-15", "2026-12-30"]) {
      const chart = geometry([0, 10000, -20000, 30000], width,
        ["2026-12-05", "2026-12-20", "2026-12-25"], today);
      const box = chart.futureAnnotation;
      if (!box) continue;
      expect(box.x).toBeGreaterThan(chart.recordedX);
      expect(box.x + box.width).toBeLessThan(chart.right);
      expect(box.y).toBeGreaterThanOrEqual(28);
      expect(box.y + box.height).toBeLessThanOrEqual(164);
      for (const [i, point] of chart.points.entries()) {
        const next = chart.points[i + 1];
        const horizontalOverlap = point.x <= box.x + box.width && (next?.x ?? chart.lastX) >= box.x &&
          point.y >= box.y && point.y <= box.y + box.height;
        expect(horizontalOverlap).toBe(false);
        if (next) {
          const verticalOverlap = next.x >= box.x && next.x <= box.x + box.width &&
            Math.max(point.y, next.y) >= box.y && Math.min(point.y, next.y) <= box.y + box.height;
          expect(verticalOverlap).toBe(false);
        }
      }
    }
  });
  it("shows a future caption in a spacious empty area and omits it when that area is too narrow", () => {
    expect(geometry([0], 1120, [], "2026-12-15").futureAnnotation).not.toBeNull();
    expect(geometry([0], 360, [], "2026-12-15").futureAnnotation).toBeNull();
    expect(geometry([0], 1120, [], "2026-12-30").futureAnnotation).toBeNull();
  });
});
