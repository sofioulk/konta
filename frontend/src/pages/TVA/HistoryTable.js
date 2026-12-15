import { Button } from "@/components/ui/Button";
import { formatDate, joursDansMois, periodLabel } from "@/utils/dates";
import { formatAmount } from "@/utils/money";
import { vatPosition } from "./Amounts";

function snapshotPeriod(snapshot) {
  const month = snapshot.periodeDebut.slice(0, 7);
  const lastDay = `${month}-${String(joursDansMois(month)).padStart(2, "0")}`;
  if (snapshot.periodeDebut === `${month}-01` && snapshot.periodeFin === lastDay)
    return periodLabel(month);
  return `${formatDate(snapshot.periodeDebut)} – ${formatDate(snapshot.periodeFin)}`;
}

const generationDate = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Africa/Casablanca",
});

export function HistoryTable({ items, onConsult }) {
  return (
    <>
      <p className="muted tva-history-timezone" id="tva-history-timezone">
        Heure de Casablanca
      </p>
      <div className="table-wrap tva-history-table-wrap" role="region"
        aria-label="Historique des récapitulatifs TVA" tabIndex={0}>
        <table className="tva-history-table" aria-label="Récapitulatifs TVA enregistrés"
          aria-describedby="tva-history-timezone">
          <thead>
            <tr>
              <th scope="col">Période</th>
              <th scope="col">Enregistré le</th>
              <th scope="col" className="tva-history-amount">Solde net (DH)</th>
              <th scope="col">Situation</th>
              <th scope="col" className="tva-history-action">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((snapshot) => {
              const position = vatPosition(snapshot.montantNetCentimes);
              return (
                <tr className="tva-history-row" key={snapshot.id}>
                  <th scope="row" className="tva-history-period">
                    {snapshotPeriod(snapshot)}
                    <small className="muted mono tva-history-reference">Réf. {snapshot.id}</small>
                  </th>
                  <td className="tva-history-date">
                    <time dateTime={snapshot.dateGeneration}>
                      {generationDate.format(new Date(snapshot.dateGeneration))}
                    </time>
                  </td>
                  <td className="mono tva-history-amount">{formatAmount(snapshot.montantNetCentimes)}</td>
                  <td data-vat-state={position.kind}>
                    <span className="tva-position-label">{position.label}</span>
                  </td>
                  <td className="tva-history-action">
                    <Button type="button"
                      aria-label={`Consulter le récapitulatif du ${formatDate(snapshot.periodeDebut)} au ${formatDate(snapshot.periodeFin)} · ID ${snapshot.id}`}
                      onClick={() => onConsult(snapshot)}>
                      Consulter
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
