import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { numeroDefinitif } from "@/domain/selectors";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { LEDGER_CHART_HEIGHT, ledgerChartGeometry, nearestLedgerPoint } from "./ledgerChartGeometry";
import "./ledger-lifeline.css";

export function LedgerLifeline({ ledger, journals, periodStart, periodEnd }) {
  const id = useId(), chartRef = useRef(null);
  const [width, setWidth] = useState(360), [hover, setHover] = useState(-1);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" }).format(new Date());
  const chart = useMemo(() => ledgerChartGeometry(ledger, width, periodStart, periodEnd, today),
    [ledger, width, periodStart, periodEnd, today]);
  const closing = ledger.soldeClotureCentimes;
  const closingLabel = periodEnd < today ? "Solde de clôture" : "Solde comptabilisé";
  const currentBoundary = periodStart <= today && today <= periodEnd;
  const boundaryLabel = chart.right - chart.left >= 140 ? `Aujourd’hui · ${formatDate(today).slice(0, 5)}` : "Aujourd’hui";
  const index = hover >= 0 ? Math.min(hover, chart.count) : -1;
  const point = chart.points[index];
  const movement = index > 0 ? ledger.lignes[index - 1] : null;
  const reference = movement ? numeroDefinitif(movement.ecriture,
    journals.find((journal) => journal.id === movement.ecriture.journalId)) : "Solde d’ouverture";
  const date = movement?.ecriture.dateEcriture ?? periodStart;
  const status = point ? point.value > 0 ? "Débiteur" : point.value < 0 ? "Créditeur" : "Solde nul" : "";
  const detail = point ? `${reference} · ${formatDate(date)}${movement?.ecriture.referencePiece
    ? ` · Pièce : ${movement.ecriture.referencePiece}` : ""}${movement
    ? ` · ${movement.ecriture.libelleEcriture} · Débit : ${formatMoney(movement.debitCentimes)} · Crédit : ${formatMoney(movement.creditCentimes)}`
    : " · Avant les mouvements de la période"}${movement && date > today
    ? " · Mouvement à date future déjà validé" : ""} · Solde : ${formatMoney(point.value)} · ${status}` : "";
  const dismiss = () => { chartRef.current?.focus(); setHover(-1); };
  const selectAtPointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * width / rect.width;
    const y = (event.clientY - rect.top) * LEDGER_CHART_HEIGHT / rect.height;
    setHover(nearestLedgerPoint(chart, x, y));
  };
  useEffect(() => {
    const update = () => {
      const next = chartRef.current?.getBoundingClientRect().width;
      if (next > 0) setWidth(Math.max(180, next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(chartRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { setHover(-1); }, [ledger]);
  return (
    <section className="glass card ledger-lifeline">
      <header><h2>Évolution du solde</h2></header>
      <p className="muted">Solde après chaque mouvement</p>
      <dl className="ledger-balance-summary" aria-label="Soldes enregistrés">
        <div>
          <dt className="muted">Solde d’ouverture</dt>
          <dd className="ledger-closing-row">
            <strong className="ledger-opening">{formatMoney(Math.abs(ledger.soldeOuvertureCentimes))}</strong>
            <span className="badge muted">{ledger.soldeOuvertureCentimes > 0 ? "Débiteur" : ledger.soldeOuvertureCentimes < 0 ? "Créditeur" : "Solde nul"}</span>
          </dd>
        </div>
        <div>
          <dt className="muted" title="Solde de toutes les écritures validées de la période, y compris à date future.">{closingLabel}</dt>
          <dd className="ledger-closing-row">
            <strong className="ledger-closing">{formatMoney(Math.abs(closing))}</strong>
            <span className="badge muted">{closing > 0 ? "Débiteur" : closing < 0 ? "Créditeur" : "Solde nul"}</span>
          </dd>
        </div>
      </dl>
      <div className="ledger-balance-chart" ref={chartRef} tabIndex={0} role="group"
        aria-label="Évolution du solde par date comptable"
        aria-describedby={`${id}-instructions ${id}-selection${chart.hasFutureDates ? ` ${id}-future` : ""}`}
        onFocus={() => setHover((current) => current < 0 ? 0 : current)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHover(-1); }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement)) setHover(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") { dismiss(); return; }
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          setHover((current) => event.key === "Home" ? 0 : event.key === "End" ? chart.count
            : Math.max(0, Math.min(chart.count, Math.max(0, current) + (event.key === "ArrowLeft" ? -1 : 1))));
        }}>
        <span id={`${id}-instructions`} className="sr-only">
          Échelle chronologique proportionnelle au temps. L’ouverture précède les mouvements de la période.
          Les mouvements d’une même date partagent la même abscisse et restent dans l’ordre du tableau.
          Utilisez les flèches gauche et droite, Début et Fin, ou les boutons précédent et suivant pour parcourir tous les soldes. Échap ferme le détail.
        </span>
        <span id={`${id}-selection`} className="sr-only" aria-live="polite">{detail}</span>
        {chart.hasFutureDates && <span id={`${id}-future`} className="sr-only">
          Période future après le {formatDate(today)} : aucune projection.
          {chart.hasFutureMovements && " Les écritures validées à date future restent incluses dans le solde comptabilisé et sont représentées en pointillés."}
        </span>}
        <svg className="ledger-balance-svg" viewBox={`0 0 ${width} ${LEDGER_CHART_HEIGHT}`} role="img"
          aria-label={`Évolution du solde : ouverture ${formatMoney(ledger.soldeOuvertureCentimes)}, ${closingLabel.toLocaleLowerCase("fr")} ${formatMoney(closing)}. ${chart.count} mouvement(s).`}
          onPointerMove={selectAtPointer}
          onPointerDown={selectAtPointer}>
          <defs>
            <clipPath id={`${id}-recorded`}><rect x={chart.left} y="20" width={chart.recordedX - chart.left} height="148" /></clipPath>
            <clipPath id={`${id}-future-range`}><rect x={chart.recordedX} y="20" width={chart.right - chart.recordedX} height="148" /></clipPath>
            <linearGradient id={`${id}-area`} x2="0" y2="1">
              <stop stopColor="var(--fx-violet)" stopOpacity=".22" /><stop offset="1" stopColor="var(--fx-cyan)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${id}-line`}><stop stopColor="var(--fx-violet)" /><stop offset="1" stopColor="var(--fx-cyan)" /></linearGradient>
          </defs>
          {chart.hasFutureDates && <rect x={chart.recordedX} y="28" width={chart.right - chart.recordedX} height="136" fill="var(--surface2)">
            <title>Période future — aucune projection</title>
          </rect>}
          <text x={chart.left} y="13" fill="var(--muted)" fontSize="11">Solde (DH)</text>
          {chart.ticks.map((tick) => <g key={tick.value}>
            {tick.value !== 0 && <line x1={chart.left} x2={chart.right} y1={tick.y} y2={tick.y} stroke="var(--border)" />}
            <text x={chart.left - 8} y={tick.y + 3.5} textAnchor="end" fill="var(--muted)" fontSize="10.5">{tick.label}</text>
          </g>)}
          <line className="ledger-zero-line" x1={chart.left} x2={chart.right} y1={chart.zero} y2={chart.zero} stroke="var(--muted)" strokeDasharray="4 4" />
          <path d={chart.area} fill={`url(#${id}-area)`} clipPath={`url(#${id}-recorded)`} />
          <path d={chart.path} fill="none" stroke={`url(#${id}-line)`} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${id}-recorded)`} />
          {chart.hasFutureMovements && <path className="ledger-future-movements" d={chart.path} fill="none" stroke="var(--violet-t)" strokeWidth="2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" clipPath={`url(#${id}-future-range)`} />}
          {currentBoundary && <g className="ledger-current-boundary">
            <line x1={chart.recordedX} x2={chart.recordedX} y1="28" y2="164" stroke="var(--muted)" strokeDasharray="2 4" />
            <text x={chart.recordedX < chart.left + 65 ? chart.left + 4 : chart.recordedX > chart.right - 65 ? chart.right - 4 : chart.recordedX} y="25"
              textAnchor={chart.recordedX < chart.left + 65 ? "start" : chart.recordedX > chart.right - 65 ? "end" : "middle"}
              fill="var(--muted)" fontSize="10.5"><title>{`Aujourd’hui : ${formatDate(today)} — heure de Casablanca`}</title>{boundaryLabel}</text>
          </g>}
          {chart.futureAnnotation && <g className="ledger-future-annotation" aria-hidden="true" pointerEvents="none">
            <rect {...chart.futureAnnotation} rx="4" fill="var(--surface2)" />
            <text x={chart.futureAnnotation.x + chart.futureAnnotation.width / 2} y={chart.futureAnnotation.y + 14}
              textAnchor="middle" fill="var(--muted)" fontSize="11">Période future — aucune projection</text>
          </g>}
          <path className="ledger-movement-markers" d={chart.markers} fill="var(--surface)" stroke="var(--violet-t)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <circle cx={chart.points[0].x} cy={chart.points[0].y} r="4" fill="var(--surface)" stroke="var(--muted)" strokeWidth="2"><title>Solde d’ouverture</title></circle>
          {point && <circle cx={point.x} cy={point.y} r="4" fill="var(--surface)" stroke="var(--violet-t)" strokeWidth="2" />}
          {chart.xTicks.map((tick, i) => <text key={tick.date} x={tick.x} y="185"
            textAnchor={i === 0 ? "start" : i === chart.xTicks.length - 1 ? "end" : "middle"}
            fill="var(--muted)" fontSize="10.5">{tick.label}</text>)}
          <text x={(chart.left + chart.right) / 2} y="210" textAnchor="middle" fill="var(--muted)" fontSize="11">Date comptable</text>
        </svg>
        {point && <div className="ledger-balance-tooltip" role="region" aria-label="Détail du solde">
          <div className="ledger-tooltip-controls">
            <button type="button" className="icon-btn" aria-label="Solde précédent" disabled={index === 0} onClick={() => setHover(index - 1)}><ChevronLeft size={15} aria-hidden="true" /></button>
            <span className="muted">{index === 0 ? "Ouverture" : `Mouvement ${index} / ${chart.count}`}</span>
            <button type="button" className="icon-btn" aria-label="Solde suivant" disabled={index === chart.count} onClick={() => setHover(index + 1)}><ChevronRight size={15} aria-hidden="true" /></button>
            <button type="button" className="icon-btn" aria-label="Fermer le détail" onClick={dismiss}><X size={15} aria-hidden="true" /></button>
          </div>
          <strong>{reference}</strong><span>{formatDate(date)}</span>
          {movement && date > today && <span className="muted">Mouvement à date future déjà validé</span>}
          {point.dayCount > 1 && <span className="muted">Mouvement {point.dayPosition} sur {point.dayCount} ce jour</span>}
          {movement ? <>
            <span>{movement.ecriture.libelleEcriture}</span>
            <dl className="ledger-tooltip-amounts">
              <div><dt>Débit</dt><dd>{formatMoney(movement.debitCentimes)}</dd></div>
              <div><dt>Crédit</dt><dd>{formatMoney(movement.creditCentimes)}</dd></div>
            </dl>
          </> : <span className="muted">Avant les mouvements de la période</span>}
          {movement?.ecriture.referencePiece && <span>Pièce : {movement.ecriture.referencePiece}</span>}
          <span className="mono">Solde : {formatMoney(point.value)}</span><span>{status}</span>
        </div>}
      </div>
      <div className="ledger-balance-legend muted" aria-label="Convention du solde">
        <span>Solde positif : débiteur</span><span>Solde négatif : créditeur</span>
        {chart.hasFutureMovements && <span className="ledger-future-key">Pointillés : écritures validées à date future</span>}
      </div>
      {!chart.count && <p className="muted">Aucun mouvement sur la période : solde inchangé.</p>}
    </section>
  );
}
