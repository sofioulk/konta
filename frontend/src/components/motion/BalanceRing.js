import { formatMoney } from "@/utils/money";
import { Check } from "lucide-react";
export function BalanceRing({ etat, large = false, showStatusText = true }) {
  return (
    <div
      className={"ring-block " + (large ? "ring-large" : "")}
      aria-live="polite"
    >
      <div className="ring-svg">
        <svg viewBox="0 0 120 120" overflow="visible" aria-hidden>
          <circle
            cx="60"
            cy="60"
            r={large ? 50 : 46}
            fill="none"
            stroke="var(--surface3)"
            strokeWidth={large ? 7 : 9}
          />
          {etat.equilibree ? (
            <circle
              cx="60"
              cy="60"
              r={large ? 50 : 46}
              fill="none"
              stroke="var(--green)"
              strokeWidth={large ? 7 : 9}
              className="ring-ok"
            />
          ) : (
            <>
              <circle
                cx="60"
                cy="60"
                r={large ? 50 : 46}
                opacity={etat.vide ? 0 : 1}
                pathLength="100"
                fill="none"
                stroke="var(--fx-violet)"
                strokeWidth={large ? 7 : 9}
                strokeLinecap="round"
                strokeDasharray={`${etat.arcDebit} 100`}
                transform="rotate(-90 60 60)"
              />
              <circle
                cx="60"
                cy="60"
                r={large ? 50 : 46}
                opacity={etat.vide ? 0 : 1}
                pathLength="100"
                fill="none"
                stroke="var(--fx-cyan)"
                strokeWidth={large ? 7 : 9}
                strokeLinecap="round"
                strokeDasharray={`${etat.arcCredit} 100`}
                transform="translate(120 0) scale(-1 1) rotate(-90 60 60)"
              />
            </>
          )}
        </svg>
        <div className="ring-center">
          {etat.equilibree ? (
            <>
              <Check size={large ? 48 : 30} />
              {large && (
                <strong className="ring-value">
                  {formatMoney(etat.debitCentimes)}
                </strong>
              )}
            </>
          ) : large ? etat.incomplete ? (
            showStatusText && <span className="muted ring-hint">Champs à compléter</span>
          ) : (
            <>
              <span
                className={etat.vide ? "muted ring-value" : "rose ring-value"}
              >
                {formatMoney(etat.ecartCentimes)}
              </span>
              {(!etat.vide || showStatusText) && <span className="muted ring-hint">
                {etat.vide ? "Saisissez les montants" : "Écart débit / crédit"}
              </span>}
            </>
          ) : null}
        </div>
      </div>
      {showStatusText && <span className={large && etat.equilibree ? "badge integrity" : "muted"}>
        {etat.equilibree
          ? large
            ? "Écriture équilibrée"
            : "Débits = Crédits"
          : etat.incomplete
            ? "À compléter"
          : etat.vide
            ? "Aucun montant"
            : "Déséquilibrée"}
      </span>}
    </div>
  );
}
