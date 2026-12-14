import { useId } from "react";
import { smooth } from "./MovementsChart";
import { formatMoney } from "@/utils/money";
export function LedgerLifeline({ values }) {
  const id = useId();
  let min = 0, max = 1;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const y = (v) => 174 - ((v - min) / (max - min)) * 158,
    points = values.map((v, i) => [
      16 + (i / Math.max(values.length - 1, 1)) * 268,
      y(v),
    ]),
    path = smooth(points),
    last = values.at(-1) ?? 0;
  return (
    <section className="glass card ledger-lifeline">
      <header className="row-between">
        <h2>Évolution du solde</h2>
        <span className="muted">↑ débiteur · ↓ créditeur</span>
      </header>
      <p className="muted">Solde après chaque mouvement · espacement non proportionnel au temps</p>
      <p className="muted">Solde de clôture</p>
      <div>
        <strong className="ledger-closing">{formatMoney(Math.abs(last))}</strong>{" "}
        <span className="badge muted">{last > 0 ? "Débiteur" : last < 0 ? "Créditeur" : "Soldé"}</span>
      </div>
      <svg viewBox="0 0 300 190" role="img" aria-label={`Évolution du solde : ouverture ${formatMoney(values[0] ?? 0)}, clôture ${formatMoney(last)}. Solde positif : débiteur ; négatif : créditeur. Points dans l’ordre des mouvements.`}>
        <defs>
          <linearGradient id={id + "area"} x2="0" y2="1">
            <stop stopColor="var(--fx-violet)" stopOpacity=".4" />
            <stop offset="1" stopColor="var(--fx-cyan)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + "line"}>
            <stop stopColor="var(--fx-violet)" />
            <stop offset="1" stopColor="var(--fx-cyan)" />
          </linearGradient>
        </defs>
        <line
          x1="16"
          y1={y(0)}
          x2="284"
          y2={y(0)}
          stroke="var(--border-hi)"
          strokeDasharray="4 4"
        />
        <text x="2" y={Math.max(12, y(0) - 4)} fill="var(--muted)" fontSize="10">0</text>
        {points.length > 0 && (
          <path
            d={
              path +
              " L" +
              points[points.length - 1][0] +
              " " +
              y(0) +
              " L16 " +
              y(0) +
              " Z"
            }
            fill={"url(#" + id + "area)"}
          />
        )}
        <path
          d={path}
          fill="none"
          stroke={"url(#" + id + "line)"}
          strokeWidth="2.5"
          pathLength="1"
          strokeDasharray="1"
          className="lifeline-path"
        />
        <circle
          cx={values.length > 1 ? 284 : 16}
          cy={y(last)}
          r="7"
          fill="var(--text)"
          stroke="var(--violet)"
          strokeWidth="4"
          className="lifeline-dot"
        />
      </svg>
    </section>
  );
}
