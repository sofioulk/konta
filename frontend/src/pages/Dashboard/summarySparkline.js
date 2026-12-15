import { totaux } from "@/domain/selectors";
import { additionnerCentimes } from "@/utils/money";

const WIDTH = 120;
const TOP = 4;
const BOTTOM = 30;

// The report already supplies daily debit and entry-count totals. Credit follows
// the same validated entries and accounting dates, without changing report logic.
export function summarySeries(movements, entries) {
  const creditByDate = new Map();
  for (const entry of entries) {
    creditByDate.set(entry.dateEcriture, additionnerCentimes(
      creditByDate.get(entry.dateEcriture) ?? 0,
      totaux([entry]).creditCentimes,
    ));
  }
  let creditCentimes = 0;
  let previousCount = 0;
  return movements.map((day) => {
    creditCentimes = additionnerCentimes(creditCentimes, creditByDate.get(day.date) ?? 0);
    const result = {
      date: day.date,
      debitCentimes: day.cumulCentimes,
      creditCentimes,
      count: day.nombre,
      hasMovement: day.nombre > previousCount,
    };
    previousCount = day.nombre;
    return result;
  });
}

export function summarySparklineGeometry(series, metric, today) {
  const last = series.at(-1);
  const moneyScale = Math.max(1, last?.debitCentimes ?? 0, last?.creditCentimes ?? 0);
  const scale = metric === "count" ? Math.max(1, last?.count ?? 0) : moneyScale;
  const x = (index) => index / Math.max(1, series.length - 1) * WIDTH;
  const y = (value) => BOTTOM - value / scale * (BOTTOM - TOP);
  const points = series.map((day, index) => ({
    index, date: day.date, value: day[metric], x: x(index), y: y(day[metric]),
    future: day.date > today, hasMovement: day.hasMovement,
  }));
  const visible = points.filter((point) => !point.future || point.hasMovement);
  const recorded = points.filter((point) => !point.future);
  const recordedEndX = recorded.at(-1)?.x ?? 0;
  const recordedValue = recorded.at(-1)?.value ?? 0;
  let recordedPath = `M0 ${BOTTOM}`;
  for (const point of recorded) {
    if (point.hasMovement) recordedPath += ` H${point.x} V${point.y}`;
  }
  recordedPath += ` H${recordedEndX}`;
  let futurePath = "";
  const futureMovements = points.filter((point) => point.future && point.hasMovement);
  if (futureMovements.length) {
    futurePath = `M${recordedEndX} ${y(recordedValue)}`;
    for (const point of futureMovements) futurePath += ` H${point.x} V${point.y}`;
  }
  return {
    points: visible,
    dayCount: series.length,
    recordedPath,
    recordedArea: recorded.some((point) => point.hasMovement)
      ? `${recordedPath} L${recordedEndX} ${BOTTOM} L0 ${BOTTOM} Z` : "",
    futurePath,
    total: last?.[metric] ?? 0,
    hasMovement: points.some((point) => point.hasMovement),
    hasFutureMovements: futureMovements.length > 0,
  };
}

export function summaryDayAtPointer(chart, x) {
  if (!chart.dayCount) return -1;
  const day = Math.max(0, Math.min(chart.dayCount - 1,
    Math.round(x / WIDTH * (chart.dayCount - 1))));
  return chart.points.findIndex((point) => point.index === day);
}
