import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { MOVEMENTS_CHART_HEIGHT, movementsChartGeometry, movementDayAtPointer } from "./movementsChartGeometry";
import "./movements-chart.css";
export const smooth = (pts) =>
  pts
    .map((p, i) => {
      if (!i) return "M" + p.join(" ");
      const q = pts[i - 1],
        mx = (q[0] + p[0]) / 2;
      return `C${mx} ${q[1]} ${mx} ${p[1]} ${p[0]} ${p[1]}`;
    })
    .join(" ");
export function Sparkline({ values, color }) {
  const max = Math.max(...values, 1);
  return (
    <svg
      viewBox="0 0 120 32"
      preserveAspectRatio="none"
      className="sparkline"
      aria-hidden
    >
      <path
        d={smooth(
          values.map((v, i) => [
            (i / Math.max(values.length - 1, 1)) * 120,
            28 - (v / max) * 24,
          ]),
        )}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        pathLength="1"
        strokeDasharray="1"
      />
    </svg>
  );
}
export function MovementsChart({ data }) {
  const id = useId(), chartRef = useRef(null);
  const [mode, setMode] = useState("cumulative"), [width, setWidth] = useState(600),
    [height, setHeight] = useState(MOVEMENTS_CHART_HEIGHT), [hover, setHover] = useState(-1);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" }).format(new Date());
  const chart = useMemo(() => movementsChartGeometry(data, width, mode, today, height), [data, width, mode, today, height]);
  const daily = mode === "daily";
  const subtitle = daily ? "Volume quotidien des débits · DH" : "Volume cumulé des débits · DH";
  const index = hover < 0 ? -1 : Math.min(hover, chart.points.length - 1);
  const selected = chart.points[index];
  const dataKey = data.map((day) => `${day.date}:${day.jourCentimes}:${day.cumulCentimes}:${day.nombre}`).join("|");
  const detail = selected ? `${formatDate(selected.date)} : ${daily ? "débits du jour" : "cumul des débits"} ${formatMoney(daily ? selected.jourCentimes : selected.cumulCentimes)}${daily ? "" : `, débits du jour ${formatMoney(selected.jourCentimes)}`}.${selected.future ? " Écritures à date future déjà validées, sans projection." : ""}` : "";
  const dismiss = () => { chartRef.current?.focus(); setHover(-1); };
  const selectAtPointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setHover(movementDayAtPointer(chart, (event.clientX - rect.left) * width / rect.width));
  };
  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0) setWidth(Math.max(180, rect.width));
      if (rect.height > 0) setHeight(Math.max(MOVEMENTS_CHART_HEIGHT, Math.round(rect.height)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [chart.hasEntries]);
  useEffect(() => { setHover(-1); }, [dataKey, mode]);
  return (
    <>
      <div className="debits-chart-header">
        <div><h2>Évolution des débits</h2><p className="muted">{subtitle}</p></div>
        <div className="segmented" role="group" aria-label="Visualisation des débits">
          <button type="button" aria-pressed={!daily} onClick={() => setMode("cumulative")}>Cumulés</button>
          <button type="button" aria-pressed={daily} onClick={() => setMode("daily")}>Quotidiens</button>
        </div>
      </div>
      {!chart.hasEntries ? <div className="empty">Aucune écriture validée sur la période.</div> : <>
        <div ref={chartRef} className="movements-chart debits-chart" tabIndex={0} role="group"
          aria-label={subtitle} aria-describedby={`${id}-instructions ${id}-selection ${id}-scope`}
          onFocus={() => setHover((value) => value < 0 && chart.points.length ? 0 : value)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHover(-1); }}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement)) setHover(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { dismiss(); return; }
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !chart.points.length) return;
            event.preventDefault();
            setHover((value) => event.key === "Home" ? 0 : event.key === "End" ? chart.points.length - 1
              : Math.max(0, Math.min(chart.points.length - 1, Math.max(0, value) + (event.key === "ArrowLeft" ? -1 : 1))));
          }}>
          <span id={`${id}-instructions`} className="sr-only">Utilisez les flèches gauche et droite, Début et Fin, ou les boutons précédent et suivant pour parcourir les dates. Touchez le graphique pour consulter une journée. Échap ferme le détail.</span>
          <span id={`${id}-selection`} className="sr-only" aria-live="polite">{detail}</span>
          <span id={`${id}-scope`} className="sr-only">Débits des écritures validées de la période, selon leur date comptable. Total : {formatMoney(chart.total)}. Les contrepassations suivent le traitement comptable existant. Ce volume ne représente ni le chiffre d’affaires, ni les dépenses, ni la trésorerie, ni le bénéfice.
            {chart.hasFutureDates && " Dates futures, sans projection. Seules les journées futures comportant des écritures déjà validées sont représentées."}
          </span>
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={subtitle}
            aria-describedby={`${id}-scope`} onPointerMove={selectAtPointer} onPointerDown={selectAtPointer}>
            <defs>
              <linearGradient id={`${id}-area`} x2="0" y2="1"><stop stopColor="var(--fx-violet)" stopOpacity=".22" /><stop offset="1" stopColor="var(--fx-cyan)" stopOpacity="0" /></linearGradient>
              <linearGradient id={`${id}-line`}><stop stopColor="var(--fx-violet)" /><stop offset="1" stopColor="var(--fx-cyan)" /></linearGradient>
              <clipPath id={`${id}-recorded`}><rect x={chart.left} y={chart.top - 2} width={chart.recordedX - chart.left} height={chart.bottom - chart.top + 4} /></clipPath>
              <clipPath id={`${id}-future`}><rect x={chart.recordedX} y={chart.top - 2} width={chart.right - chart.recordedX} height={chart.bottom - chart.top + 4} /></clipPath>
            </defs>
            {chart.hasFutureDates && <rect x={chart.recordedX} y={chart.top} width={chart.right - chart.recordedX} height={chart.bottom - chart.top} fill="var(--surface2)"><title>Dates futures, sans projection</title></rect>}
            <text x={chart.left} y="13" fill="var(--muted)" fontSize="11">Débits (DH)</text>
            {chart.ticks.map((tick) => <g key={tick.value}>
              <line className={tick.value === 0 ? "debits-zero-line" : "debits-gridline"} x1={chart.left} x2={chart.right} y1={tick.y} y2={tick.y} stroke={tick.value === 0 ? "var(--muted)" : "var(--border)"} />
              <text x={chart.left - 8} y={tick.y + 3.5} textAnchor="end" fill="var(--muted)" fontSize="10.5">{tick.label}</text>
            </g>)}
            {daily ? <g className="debits-daily-bars">{chart.points.map((point) => point.jourCentimes > 0 && <rect key={point.date}
              x={point.x - chart.barWidth / 2} y={point.y} width={chart.barWidth} height={chart.bottom - point.y} rx="1.5"
              fill={point.future ? "var(--surface2)" : `url(#${id}-line)`} stroke={point.future ? "var(--violet-t)" : "none"} strokeWidth="1.5" strokeDasharray={point.future ? "3 2" : undefined} />)}</g> : <>
              <path d={chart.area} fill={`url(#${id}-area)`} clipPath={`url(#${id}-recorded)`} />
              <path className="debits-cumulative-line" d={chart.path} fill="none" stroke={`url(#${id}-line)`} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${id}-recorded)`} />
              {chart.hasFutureMovements && <path className="debits-future-line" d={chart.path} fill="none" stroke="var(--violet-t)" strokeWidth="2" strokeDasharray="4 4" clipPath={`url(#${id}-future)`} />}
            </>}
            {chart.currentBoundary && <g className="debits-current-boundary">
              <line x1={chart.recordedX} x2={chart.recordedX} y1={chart.top} y2={chart.bottom} stroke="var(--muted)" strokeDasharray="2 4" />
              <text x={chart.recordedX < chart.left + 65 ? chart.left + 4 : chart.recordedX > chart.right - 65 ? chart.right - 4 : chart.recordedX} y="27" fontSize="10.5" fill="var(--muted)"
                textAnchor={chart.recordedX < chart.left + 65 ? "start" : chart.recordedX > chart.right - 65 ? "end" : "middle"}>
                <title>{`Aujourd’hui : ${formatDate(today)} — heure de Casablanca`}</title>{`Aujourd’hui · ${formatDate(today).slice(0, 5)}`}
              </text>
            </g>}
            {selected && <g className="debits-selection" pointerEvents="none">
              <line x1={selected.x} x2={selected.x} y1={chart.top} y2={chart.bottom} stroke="var(--muted)" strokeDasharray="2 4" />
              <circle cx={selected.x} cy={selected.y} r="4" fill="var(--surface)" stroke="var(--violet-t)" strokeWidth="2" />
            </g>}
            {chart.xTicks.map((tick, i) => <text key={tick.date} x={tick.x} y={chart.bottom + 21} fill="var(--muted)" fontSize="10.5"
              textAnchor={i === 0 ? "start" : i === chart.xTicks.length - 1 ? "end" : "middle"}>{tick.label}</text>)}
            <text x={(chart.left + chart.right) / 2} y={chart.bottom + 46} textAnchor="middle" fill="var(--muted)" fontSize="11">Date comptable</text>
          </svg>
          {selected && <div className="debits-chart-tip" role="region" aria-label="Détail des débits">
            <div className="debits-tip-controls">
              <button type="button" className="icon-btn" aria-label="Journée précédente" disabled={index === 0} onClick={() => setHover(index - 1)}><ChevronLeft size={15} aria-hidden="true" /></button>
              <strong>{formatDate(selected.date)}</strong>
              <button type="button" className="icon-btn" aria-label="Journée suivante" disabled={index === chart.points.length - 1} onClick={() => setHover(index + 1)}><ChevronRight size={15} aria-hidden="true" /></button>
              <button type="button" className="icon-btn" aria-label="Fermer le détail" onClick={dismiss}><X size={15} aria-hidden="true" /></button>
            </div>
            <dl>{!daily && <div><dt>Cumul des débits</dt><dd>{formatMoney(selected.cumulCentimes)}</dd></div>}
              <div><dt>Débits du jour</dt><dd>{formatMoney(selected.jourCentimes)}</dd></div></dl>
            {selected.future && <span className="muted">Écritures à date future déjà validées</span>}
          </div>}
        </div>
        {chart.hasFutureDates && <p className="debits-future-note muted">Dates futures, sans projection{chart.hasFutureMovements ? " · Pointillés : écritures déjà validées" : ""}</p>}
      </>}
    </>
  );
}
