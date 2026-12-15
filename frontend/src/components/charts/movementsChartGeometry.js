import { ledgerAxisAmount } from "./ledgerChartGeometry";

export const MOVEMENTS_CHART_HEIGHT = 216;
const time = (date) => Date.parse(`${date}T00:00:00Z`);

// Presentation only: daily amounts and cumulative centimes come from useRapports.
export function movementsChartGeometry(data, width, mode, today, height = MOVEMENTS_CHART_HEIGHT) {
  const first = data[0]?.date, last = data.at(-1)?.date;
  const recorded = data.map((day, index) => ({ ...day,
    hasMovement: day.jourCentimes > 0 || day.nombre > (data[index - 1]?.nombre ?? 0),
  }));
  const visible = recorded.filter((day) => day.date <= today || day.hasMovement);
  const maximum = Math.max(0, ...data.map((day) => mode === "daily" ? day.jourCentimes : day.cumulCentimes));
  const rawStep = (maximum || 100) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const factor = [1, 2, 2.5, 5, 10].find((n) => n >= rawStep / magnitude) ?? 10;
  const step = Math.max(1, Math.ceil(factor * magnitude));
  const ceiling = Math.max(step, Math.ceil(maximum / step) * step);
  const values = Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step);
  const left = Math.max(58, ...values.map((value) => ledgerAxisAmount(value).length * 6.4 + 12));
  const right = Math.max(left + 32, width - 14), top = 34;
  const bottom = Math.max(MOVEMENTS_CHART_HEIGHT, height) - 52;
  const startX = left + 8, endX = right - 8;
  const x = (date) => startX + (time(date) - time(first)) / Math.max(1, time(last) - time(first)) * (endX - startX);
  const y = (value) => bottom - value / ceiling * (bottom - top);
  const points = visible.map((day) => ({ ...day, x: x(day.date),
    y: y(mode === "daily" ? day.jourCentimes : day.cumulCentimes), future: day.date > today }));
  const recordedThrough = !first ? null : today < first ? first : today > last ? last : today;
  const recordedX = recordedThrough ? x(recordedThrough) : startX;
  const lastX = Math.max(recordedX, points.at(-1)?.x ?? startX);
  let path = `M${startX} ${bottom}`;
  for (const point of points) {
    path += ` H${point.x}`;
    if (point.hasMovement) path += ` V${point.y}`;
  }
  path += ` H${lastX}`;
  const xTicks = [];
  for (const day of data) {
    const px = x(day.date);
    if (day.date === first || day.date === last ||
      (px - xTicks.at(-1).x >= 52 && endX - px >= 52))
      xTicks.push({ x: px, date: day.date, label: `${day.date.slice(8, 10)}/${day.date.slice(5, 7)}` });
  }
  const dayWidth = (endX - startX) / Math.max(data.length - 1, 1);
  return { points, path, left, right, top, bottom, startX, endX, recordedX, lastX, step,
    ticks: values.map((value) => ({ value, y: y(value), label: ledgerAxisAmount(value) })), xTicks,
    barWidth: Math.max(2, Math.min(14, dayWidth * .65)),
    hasEntries: recorded.some((day) => day.hasMovement),
    hasFutureDates: Boolean(last && today < last), currentBoundary: Boolean(first && first <= today && today <= last),
    hasFutureMovements: points.some((point) => point.future),
    total: data.at(-1)?.cumulCentimes ?? 0,
    area: `${path} L${lastX} ${bottom} L${startX} ${bottom} Z`,
  };
}

export function movementDayAtPointer(chart, x) {
  // Snap to a calendar day, not across gaps of unrecorded future dates.
  const allTicks = chart.xTicks;
  if (!allTicks.length) return -1;
  const first = time(allTicks[0].date), last = time(allTicks.at(-1).date);
  const day = Math.round((x - chart.startX) / Math.max(1, chart.endX - chart.startX) * (last - first) / 86400000);
  const date = new Date(first + Math.max(0, Math.min((last - first) / 86400000, day)) * 86400000).toISOString().slice(0, 10);
  return chart.points.findIndex((point) => point.date === date);
}
