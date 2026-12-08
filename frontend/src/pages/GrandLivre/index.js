import { useSearchParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { calculerGrandLivre } from "@/domain/ledger";
import { LedgerLifeline } from "@/components/charts/LedgerLifeline";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatMoney, formatAmount, additionnerCentimes } from "@/utils/money";
export default function GrandLivre() {
  const d = useRapports();
  const [params, setParams] = useSearchParams();
  if (d.etatRapport !== "valid")
    return <div className="page"><ReportState rapport={d} /></div>;
  const requestedId = params.get("compte");
  const compte = requestedId
    ? d.comptes.find((c) => c.id === requestedId)
    : d.comptes[0];
  const gl = compte ? calculerGrandLivre(compte, d.ecritures, d.bornes, d.journaux) : null;
  return (
    <div className="page">
      <PageHeader
        titre="Grand livre"
        description={
          (compte
            ? compte.numeroCompte + " — " + compte.libelleCompte + " · "
            : "") + periodLabel(d.periode)
        }
        actions={
          <>
            {" "}
            <label className="ledger-selector">
              <span className="sr-only">Compte</span>
              <select
                className="select"
                value={compte?.id ?? ""}
                onChange={(e) => setParams({ compte: e.target.value })}
              >
                {[...d.comptes]
                  .sort((a, b) => a.numeroCompte.localeCompare(b.numeroCompte))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numeroCompte} — {c.libelleCompte}
                    </option>
                  ))}
              </select>
            </label>
            <Button onClick={() => print()}>
              <Printer size={16} />
              Imprimer
            </Button>
          </>
        }
      />

      {requestedId && !compte && (
        <div className="error" role="alert">
          Compte introuvable.
        </div>
      )}
      {gl && (
        <div className="ledger-grid">
          <div className="glass table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Réf.</th>
                  <th>Libellé</th>
                  <th>Débit</th>
                  <th>Crédit</th>
                  <th>Solde</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={5} className="muted">
                    Report à nouveau (solde d’ouverture)
                  </td>
                  <td className="mono">
                    {formatAmount(Math.abs(gl.soldeOuvertureCentimes))}{" "}
                    {gl.soldeOuvertureCentimes > 0
                      ? "D"
                      : gl.soldeOuvertureCentimes < 0
                        ? "C"
                        : ""}
                  </td>
                </tr>
                {gl.lignes.map((l) => (
                  <tr key={l.id}>
                    <td className="mono">
                      {formatDate(l.ecriture.dateEcriture)}
                    </td>
                    <td className="mono">{l.ecriture.numeroEcriture ?? l.ecriture.referencePiece ?? `#${l.ecriture.id}`}</td>
                    <td>{l.ecriture.libelleEcriture}</td>
                    <td className="mono">
                      {l.debitCentimes ? formatAmount(l.debitCentimes) : ""}
                    </td>
                    <td className="mono">
                      {l.creditCentimes ? formatAmount(l.creditCentimes) : ""}
                    </td>
                    <td className="mono">
                      {formatAmount(Math.abs(l.soldeCentimes))}{" "}
                      {l.soldeCentimes > 0
                        ? "D"
                        : l.soldeCentimes < 0
                          ? "C"
                          : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={3}>
                    Totaux · solde de clôture{" "}
                    {gl.soldeClotureCentimes > 0
                      ? "Débiteur"
                      : gl.soldeClotureCentimes < 0
                        ? "Créditeur"
                        : "Soldé"}
                  </th>
                  <th className="mono">
                    {formatMoney(
                      gl.lignes.reduce(
                        (s, l) => additionnerCentimes(s, l.debitCentimes),
                        0,
                      ),
                    )}
                  </th>
                  <th className="mono">
                    {formatMoney(
                      gl.lignes.reduce(
                        (s, l) => additionnerCentimes(s, l.creditCentimes),
                        0,
                      ),
                    )}
                  </th>
                  <th className="mono">
                    {formatMoney(Math.abs(gl.soldeClotureCentimes))}
                  </th>
                </tr>
              </tfoot>
            </table>
            {!gl.lignes.length && (
              <div className="empty">
                Aucun mouvement pour ce compte sur la période.
              </div>
            )}
          </div>
          <LedgerLifeline
            values={[
              gl.soldeOuvertureCentimes,
              ...gl.lignes.map((l) => l.soldeCentimes),
            ]}
          />
        </div>
      )}
    </div>
  );
}
