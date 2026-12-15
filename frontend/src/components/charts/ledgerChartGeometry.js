const compactDh = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const axisDh = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export const ledgerAxisAmount = (centimes) => Math.abs(centimes) >= 100000000
  ? compactDh.format(centimes / 100) : axisDh.format(centimes / 100).replace(/[\u202f\u00a0]/g, " ");
const dayTime = (date) => Date.parse(`${date}T00:00:00Z`);
export const LEDGER_CHART_HEIGHT = 216;

// Keep the future caption inside its shaded area and clear of the plotted values.
function futureAnnotation(points, recordedX, right, lastX, zero) {
  const width = 240, height = 20;
  if (right - recordedX < width + 24) return null;
  const x = (recordedX + right - width) / 2;
  for (const centerY of [46, 76, 106, 136]) {
    const y = centerY - height / 2;
    const left = x - 6, end = x + width + 6, top = y - 6, bottom = y + height + 6;
    if (zero >= top && zero <= bottom) continue;
    let overlaps = false;
    for (let i = 0; i < points.length; i++) {
      const point = points[i], next = points[i + 1];
      const segmentEnd = next?.x ?? lastX;
      if (point.x <= end && segmentEnd >= left && point.y >= top && point.y <= bottom) {
        overlaps = true; break;
      }
      if (next && next.x >= left && next.x <= end &&
        Math.max(point.y, next.y) >= top && Math.min(point.y, next.y) <= bottom) {
        overlaps = true; break;
      }
    }
    if (!overlaps) return { x, y, width, height };
  }
  return null;
}

// Presentation coordinates only: balances are supplied by the ledger.
export function ledgerChartGeometry(ledger, width, periodStart, periodEnd, today = periodEnd) {
  const records = [{ value: ledger.soldeOuvertureCentimes, date: periodStart },
    ...ledger.lignes.map((line) => ({ value: line.soldeCentimes, date: line.ecriture.dateEcriture }))];
  let min = 0, max = 0;
  for (const { value } of records) { min = Math.min(min, value); max = Math.max(max, value); }
  if (min === max) { min = -100; max = 100; }
  const rawStep = (max - min) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const factor = [1, 2, 2.5, 5, 10].find((item) => item >= rawStep / magnitude) ?? 10;
  const step = Math.max(1, Math.ceil(factor * magnitude));
  const firstTick = Math.floor(min / step), lastTick = Math.ceil(max / step);
  min = firstTick * step; max = lastTick * step;
  const candidates = Array.from({ length: lastTick - firstTick + 1 }, (_, i) => (firstTick + i) * step);
  const left = Math.max(58, ...candidates.map((v) => ledgerAxisAmount(v).length * 6.4 + 12));
  const right = Math.max(left + 20, width - 14), top = 28, bottom = 164;
  const y = (value) => bottom - (value - min) / (max - min) * (bottom - top);
  const start = dayTime(periodStart), end = dayTime(periodEnd);
  const x = (date) => left + (dayTime(date) - start) / Math.max(end - start, 1) * (right - left);
  const points = records.map((record, index) => ({ ...record, index, x: x(record.date), y: y(record.value) }));
  const groups = [];
  for (const point of points) {
    let group = groups.at(-1);
    if (!group || group.date !== point.date) {
      group = { date: point.date, x: point.x, points: [] };
      groups.push(group);
    }
    group.points.push(point);
  }
  for (const group of groups) {
    const movements = group.points.filter((point) => point.index > 0);
    movements.forEach((point, index) => { point.dayPosition = index + 1; point.dayCount = movements.length; });
  }
  let path = points.length ? `M${points[0].x} ${points[0].y}` : "";
  for (let i = 1; i < points.length; i++) path += ` H${points[i].x} V${points[i].y}`;
  // Do not extend a recorded balance into dates that have not occurred.
  // Future-dated validated movements are still supplied by the ledger and retained.
  const recordedThrough = today < periodStart ? periodStart : today > periodEnd ? periodEnd : today;
  const recordedX = x(recordedThrough);
  const lastX = Math.max(recordedX, points.at(-1).x);
  path += ` H${lastX}`;
  const zero = y(0);
  const ticks = candidates.map((value) => ({ value, y: y(value), label: ledgerAxisAmount(value) }));
  const dates = [...new Set([...groups.map((group) => group.date), periodEnd])];
  const xTicks = [];
  for (const date of dates) {
    const tick = { date, x: x(date), label: `${date.slice(8, 10)}/${date.slice(5, 7)}` };
    if (date === periodEnd) {
      if (xTicks.length > 1 && tick.x - xTicks.at(-1).x < 48) xTicks.pop();
      if (xTicks.at(-1)?.date !== date) xTicks.push(tick);
    } else if (!xTicks.length || tick.x - xTicks.at(-1).x >= 48) xTicks.push(tick);
  }
  // One SVG path keeps even long histories lightweight; pointer/keyboard selection
  // still resolves every individual movement, including coincident markers.
  const markers = points.slice(1).map(({ x, y }) =>
    `M${x - 2.5} ${y} a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0`).join(" ");
  return { points, groups, path, markers, zero, ticks, xTicks, left, right, step,
    futureAnnotation: today < periodEnd ? futureAnnotation(points, recordedX, right, lastX, zero) : null,
    recordedX, hasFutureDates: today < periodEnd,
    hasFutureMovements: ledger.lignes.some((line) => line.ecriture.dateEcriture > today),
    count: ledger.lignes.length, lastX,
    area: `${path} L${lastX} ${zero} L${left} ${zero} Z` };
}

export function nearestLedgerPoint(chart, x, y) {
  let low = 0, high = chart.groups.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (chart.groups[mid].x < x) low = mid + 1; else high = mid;
  }
  const group = low > 0 && Math.abs(chart.groups[low - 1].x - x) <= Math.abs(chart.groups[low].x - x)
    ? chart.groups[low - 1] : chart.groups[low];
  let nearest = group.points.at(-1);
  for (const point of group.points)
    if (Math.abs(point.y - y) < Math.abs(nearest.y - y)) nearest = point;
  return nearest.index;
}
