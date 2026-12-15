import { ArrowUpRight, Info } from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { vatPosition } from "@/pages/TVA/Amounts";
import { formatMoney } from "@/utils/money";
import "./tva-card.css";

// The comparison is visual only; accounting amounts and the signed net come from useRapports.
export function tvaComparison(billed, recoverable) {
  if (billed < 0 || recoverable < 0 || (billed === 0 && recoverable === 0))
    return null;
  const maximum = BigInt(Math.max(billed, recoverable));
  return {
    billedPercent: Number(BigInt(billed) * 1_000_000n / maximum) / 10_000,
    recoverablePercent: Number(BigInt(recoverable) * 1_000_000n / maximum) / 10_000,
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
          <div className="dashboard-tva__components">
            {[
              ["TVA facturée nette", tva.tvaCollecteeCentimes, "dashboard-tva__billed", comparison?.billedPercent],
              ["TVA récupérable nette", tva.tvaDeductibleCentimes, "dashboard-tva__recoverable", comparison?.recoverablePercent],
            ].map(([label, amount, barClass, percent]) => (
              <div className="dashboard-tva__component" key={label}>
                <div className="dashboard-tva__component-head">
                  <span className="dashboard-tva__component-label">{label}</span>
                  <strong className="mono dashboard-tva__component-amount">{formatMoney(amount)}</strong>
                </div>
                {comparison && <div className="dashboard-tva__comparison" role="img"
                  aria-label={`${label} : ${Math.round(percent)} % du montant le plus élevé.`}>
                  <span className={barClass} style={{ width: `${percent}%` }} />
                </div>}
              </div>
            ))}
          </div>
          <p className="muted dashboard-tva__note">
            <Info size={13} aria-hidden="true" />
            Calcul indicatif basé sur les écritures validées de la période.
          </p>
        </>
      )}
    </SpotlightCard>
  );
}
