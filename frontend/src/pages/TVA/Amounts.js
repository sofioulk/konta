import { formatAmount, formatMoney } from "@/utils/money";

// Presentation only: the signed net amount is supplied by the accounting report
// or the immutable saved snapshot, never recomputed here.
export function vatPosition(net) {
  if (net > 0) return { kind: "payable", label: "TVA à payer — indicative" };
  if (net < 0) return { kind: "credit", label: "Crédit de TVA — indicatif" };
  return { kind: "zero", label: "Solde nul" };
}

export function Amounts({ snapshot, print = false }) {
  const rows = [
    ["TVA facturée nette", snapshot.tvaCollecteeCentimes, "billed"],
    ["TVA récupérable nette", snapshot.tvaDeductibleCentimes, "recoverable"],
  ];
  const position = vatPosition(snapshot.montantNetCentimes);
  return (
    <>
      {print ? (
        <div className="glass table-wrap">
          <table aria-label="Montants du récapitulatif TVA">
            <thead>
              <tr>
                <th scope="col">Libellé</th>
                <th scope="col">Montant en DH</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, amount]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td className="mono">{formatAmount(amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Solde net de TVA</th>
                <th className="mono">{formatAmount(snapshot.montantNetCentimes)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <dl className="tva-amounts tva-summary-grid">
          {rows.map(([label, amount, tone]) => (
            <div className={`tva-summary-card tva-summary-${tone}`} key={label}>
              <dt>{label}</dt>
              <dd className="mono">{formatMoney(amount)}</dd>
            </div>
          ))}
          <div className="tva-summary-card tva-net-card" data-vat-state={position.kind}>
            <dt>Solde net de TVA</dt>
            <dd>
              <strong className="mono">{formatMoney(snapshot.montantNetCentimes)}</strong>
              <span className="tva-position-label">{position.label}</span>
            </dd>
          </div>
        </dl>
      )}
      {print && <p className="muted tva-calculation-detail">{snapshot.montantNetCentimes > 0
        ? "TVA facturée nette supérieure à la TVA récupérable nette."
        : snapshot.montantNetCentimes < 0
          ? "TVA récupérable nette supérieure à la TVA facturée nette."
          : "Solde net nul."}
        {(snapshot.tvaCollecteeCentimes < 0 || snapshot.tvaDeductibleCentimes < 0) &&
          " Un montant négatif indique un mouvement net de sens opposé, sans impliquer nécessairement une contrepassation."}
      </p>}
    </>
  );
}
