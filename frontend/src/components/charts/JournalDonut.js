import { useState } from "react";
import { journalColor } from "@/domain/selectors";
import { formatAmount, additionnerCentimes } from "@/utils/money";
export function JournalDonut({ data }) {
  const [amount, setAmount] = useState(false),
    total = data.reduce(
      (s, d) =>
        amount ? additionnerCentimes(s, d.montantCentimes) : s + d.nombre,
      0,
    );
  let offset = 0;
  return (
    <>
      <div className="row-between">
        <h2>Activité par journal</h2>
        <div
          className="segmented"
          role="group"
          aria-label="Mesure du graphique"
        >
          <button aria-pressed={!amount} onClick={() => setAmount(false)}>
            Écritures
          </button>
          <button aria-pressed={amount} onClick={() => setAmount(true)}>
            Montants
          </button>
        </div>
      </div>
      <div className="donut-content">
        <div className="donut">
          <svg
            viewBox="0 0 180 180"
            aria-label="Répartition par journal"
            role="img"
          >
            <circle
              cx="90"
              cy="90"
              r="70"
              fill="none"
              stroke="var(--surface3)"
              strokeWidth="16"
            />
            {data.map((d) => {
              const part = total
                  ? (amount ? d.montantCentimes : d.nombre) / total
                  : 0,
                start = offset;
              offset += part;
              return (
                <circle
                  key={d.journal.id}
                  cx="90"
                  cy="90"
                  r="70"
                  fill="none"
                  stroke={journalColor(d.journal.codeJournal)}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(0, part * 440 - (part > 0 && part < 1 ? 4 : 0))} 440`}
                  strokeDashoffset={-start * 440}
                />
              );
            })}
          </svg>
          <div className="donut-center">
            <strong>{amount ? formatAmount(total) : total}</strong>
            <span className="muted">
              {amount ? "DH mouvementés" : "écritures"}
            </span>
          </div>
        </div>
        <div className="donut-legend">
          {data
            .filter((d) => d.nombre)
            .map((d) => (
              <div className="row-between" key={d.journal.id}>
                <i
                  style={{ background: journalColor(d.journal.codeJournal) }}
                />
                <span className="mono">{d.journal.codeJournal}</span>
                <span className="muted">{d.journal.libelleJournal}</span>
                <span className="mono">
                  {(((amount ? d.montantCentimes : d.nombre) / total) * 100)
                    .toFixed(2)
                    .replace(".", ",")}{" "}
                  %
                </span>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}
