import { useId, useState } from "react";
import { ArrowRight } from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { BalanceRing } from "@/components/motion/BalanceRing";
import { NumberTicker } from "@/components/motion/NumberTicker";
import { etatEquilibre } from "@/domain/selectors";
import { formatAmount, formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { summarySeries, summarySparklineGeometry, summaryDayAtPointer } from "./summarySparkline";
import "./accounting-summary.css";

export function SummarySparkline({ series, metric, label, color, today }) {
  const id = useId();
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const chart = summarySparklineGeometry(series, metric, today);
  const selected = chart.points[selectedIndex];
  const value = (amount) => metric === "count"
    ? `${amount} écriture${amount === 1 ? "" : "s"}` : formatMoney(amount);
  const detail = selected ? `${formatDate(selected.date)} : ${label.toLowerCase()} ${value(selected.value)}${selected.future ? ". Écritures à date future déjà validées." : "."}` : "";
  const selectPointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0)
      setSelectedIndex(summaryDayAtPointer(chart,
        (event.clientX - rect.left) / rect.width * 120));
  };

  return (
    <div className="summary-sparkline" tabIndex={0} role="group"
      aria-label={`${label} selon la date comptable. Valeur finale : ${value(chart.total)}.`}
      aria-describedby={`${id}-instructions ${id}-detail`}
      onFocus={() => setSelectedIndex((index) => index < 0 && chart.points.length ? chart.points.length - 1 : index)}
      onBlur={() => setSelectedIndex(-1)}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch" && !event.currentTarget.contains(document.activeElement))
          setSelectedIndex(-1);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { setSelectedIndex(-1); return; }
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !chart.points.length) return;
        event.preventDefault();
        setSelectedIndex((index) => event.key === "Home" ? 0
          : event.key === "End" ? chart.points.length - 1
            : Math.max(0, Math.min(chart.points.length - 1,
              (index < 0 ? chart.points.length - 1 : index) + (event.key === "ArrowLeft" ? -1 : 1))));
      }}>
      <span id={`${id}-instructions`} className="sr-only">Utilisez les flèches gauche et droite, Début et Fin pour parcourir les dates. Touchez le graphique pour voir une date. Échap ferme le détail.</span>
      <span id={`${id}-detail`} className="sr-only" aria-live="polite">{detail}</span>
      <svg viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true"
        onPointerMove={selectPointer} onPointerDown={selectPointer}>
        <defs><linearGradient id={`${id}-fill`} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient></defs>
        {chart.recordedArea && <path d={chart.recordedArea} fill={`url(#${id}-fill)`} />}
        <path d={chart.recordedPath} fill="none" stroke={chart.hasMovement ? color : "var(--muted)"}
          strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {chart.hasFutureMovements && <path d={chart.futurePath} fill="none" stroke={color}
          strokeWidth="1.8" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
        {selected && <circle cx={selected.x} cy={selected.y} r="2.5" fill="var(--surface)"
          stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      </svg>
      {selected && <span className="summary-sparkline__tip" role="tooltip">
        <strong>{formatDate(selected.date)}</strong> · {value(selected.value)}
        {selected.future && <small>Écriture future déjà validée</small>}
      </span>}
    </div>
  );
}

export function AccountingSummaryCard({ report, onDrafts }) {
  const series = summarySeries(report.mouvements, report.entries);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" }).format(new Date());
  const draftCount = report.ecritures.filter((entry) => entry.validatedAt === null &&
    entry.dateEcriture >= report.bornes.debut && entry.dateEcriture <= report.bornes.fin).length;
  const lineCount = report.entries.reduce((sum, entry) => sum + entry.lignes.length, 0);
  const etat = etatEquilibre(report.totaux.debitCentimes, report.totaux.creditCentimes);
  const balanced = report.entries.length > 0 && report.balance.equilibree && etat.equilibree;
  const anomalous = !report.balance.equilibree || (report.entries.length > 0 && !etat.equilibree);
  const status = anomalous ? "anomaly" : balanced ? "balanced" : "empty";
  const metrics = [
    { label: "Total des débits", amount: report.totaux.debitCentimes,
      metric: "debitCentimes", color: "var(--violet)" },
    { label: "Total des crédits", amount: report.totaux.creditCentimes,
      metric: "creditCentimes", color: "var(--cyan)" },
    { label: "Écritures validées", amount: report.entries.length,
      metric: "count", color: "var(--green)" },
  ];

  return (
    <SpotlightCard className="dashboard-situation" data-accounting-state={status}>
      <h2>Synthèse comptable</h2>
      <div className="summary-metrics">
        {metrics.map((item) => (
          <div className="summary-metric" key={item.metric}>
            <p className="muted summary-metric__label">{item.label}</p>
            <div className="summary-metric__value">
              <strong><NumberTicker value={item.amount}
                format={item.metric === "count" ? undefined : formatAmount} /></strong>
              {item.metric !== "count" && <small className="muted">DH</small>}
            </div>
            <p className="muted summary-metric__detail">
              {item.metric === "count"
                ? `${lineCount} ligne${lineCount === 1 ? "" : "s"} comptable${lineCount === 1 ? "" : "s"}`
                : "Évolution cumulée"}
            </p>
            <SummarySparkline key={report.periode} series={series} metric={item.metric} label={item.label}
              color={item.color} today={today} />
          </div>
        ))}
      </div>
      <div className="summary-footer">
        <div className="summary-footer__status" role="status">
          <BalanceRing etat={{ ...etat, equilibree: balanced }} showStatusText={false} />
          <div>
            <strong>{balanced ? "Équilibre comptable" : anomalous ? "Anomalie comptable" : "Période sans mouvement"}</strong>
            <span className="muted">{balanced ? "Débits = Crédits" : anomalous
              ? "Vérifiez la balance et les écritures." : "Aucune écriture validée"}</span>
          </div>
        </div>
        {draftCount > 0 ? <button className="text-btn summary-footer__drafts" onClick={onDrafts}>
          {draftCount} brouillon{draftCount === 1 ? "" : "s"} sur la période <ArrowRight size={14} aria-hidden="true" />
        </button> : <span className="muted summary-footer__drafts">Aucun brouillon sur la période</span>}
      </div>
    </SpotlightCard>
  );
}
