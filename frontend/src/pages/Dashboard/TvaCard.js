import { ArrowUpRight } from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { vatPosition } from "@/pages/TVA/Amounts";
import { formatMoney } from "@/utils/money";
import "./tva-card.css";

// The comparison is visual only; accounting amounts and the signed net come from useRapports.
export function tvaComparison(billed, recoverable) {
  if (billed < 0 || recoverable < 0 || (billed === 0 && recoverable === 0))
    return null;
  const total = BigInt(billed) + BigInt(recoverable);
  return {
    billedPercent: Number(BigInt(billed) * 1_000_000n / total) / 10_000,
  };
}

export function TvaCard({ tva, error, onOpen }) {
  const position = tva ? vatPosition(tva.montantNetCentimes) : null;
  const comparison = tva
    ? tvaComparison(tva.tvaCollecteeCentimes, tva.tvaDeductibleCentimes)
    : null;

  return (
    <SpotlightCard className="dashboard-tva">
      <div className="row-between dashboard-tva__header">
        <h2>TVA de la période</h2>
        <button className="text-btn dashboard-tva__link" data-noprint onClick={onOpen}>
          Voir la TVA <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </div>
      {!tva && <p className="error" role="alert">TVA indisponible : {error}</p>}
      {tva && (
        <>
          <div className="dashboard-tva__net" data-vat-state={position.kind}>
            <p className="muted dashboard-tva__net-label">Solde net de TVA</p>
            <strong className="mono dashboard-tva__net-amount">{formatMoney(tva.montantNetCentimes)}</strong>
            <span className="dashboard-tva__position">{position.label}</span>
          </div>
          {comparison && (
            <div
              className="dashboard-tva__comparison"
              role="img"
              aria-label={`Comparaison des composantes : TVA facturée nette ${formatMoney(tva.tvaCollecteeCentimes)} ; TVA récupérable nette ${formatMoney(tva.tvaDeductibleCentimes)}.`}
            >
              <span className="dashboard-tva__billed" style={{ width: `${comparison.billedPercent}%` }} />
              <span className="dashboard-tva__recoverable" />
            </div>
          )}
          <dl className="dashboard-tva__pair">
            <div>
              <dt>TVA facturée nette</dt>
              <dd className="mono">{formatMoney(tva.tvaCollecteeCentimes)}</dd>
            </div>
            <div>
              <dt>TVA récupérable nette</dt>
              <dd className="mono">{formatMoney(tva.tvaDeductibleCentimes)}</dd>
            </div>
          </dl>
          <p className="muted dashboard-tva__note">
            Calcul indicatif basé sur les écritures validées de la période.
          </p>
        </>
      )}
    </SpotlightCard>
  );
}
