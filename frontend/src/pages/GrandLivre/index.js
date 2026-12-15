import { useSearchParams } from "react-router-dom";
import { Printer, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { EntryTraceability } from "@/components/accounting/EntryTraceability";
import { useRapports } from "@/hooks/useRapports";
import { calculerGrandLivre } from "@/domain/ledger";
import { LedgerLifeline } from "@/components/charts/LedgerLifeline";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatMoney, formatAmount } from "@/utils/money";
import { numeroDefinitif } from "@/domain/selectors";
import "./header.css";
export default function GrandLivre() {
  const d = useRapports();
  const [params, setParams] = useSearchParams();
  if (d.etatRapport !== "valid")
    return <div className="page ledger-page"><PageHeader titre="Grand livre" /><ReportState rapport={d} /></div>;
  const requestedId = params.get("compte");
  const compte = params.has("compte")
    ? d.comptes.find((c) => c.id === requestedId)
    : d.comptes[0];
  const gl = compte ? calculerGrandLivre(compte, d.historique, d.bornes, d.journaux) : null;
  const validees = d.ecritures.filter((entry) => entry.validatedAt !== null);
  return (
    <div className="page ledger-page">
      <PageHeader
        titre="Grand livre"
        description={periodLabel(d.periode) + " · D : débiteur · C : créditeur"}
        actions={
          <Button disabled={!gl} onClick={() => print()}>
            <Printer size={16} />
            Imprimer
          </Button>
        }
      />
      <div className="ledger-account-row" data-noprint>
        <label className="ledger-selector">
          <span className="sr-only">Compte</span>
          <select
            className="select"
            value={compte?.id ?? ""}
            title={compte ? `${compte.numeroCompte} — ${compte.libelleCompte}` : undefined}
            onChange={(e) => setParams({ compte: e.target.value })}
          >
            {!compte && <option value="" disabled>
              {d.comptes.length ? "Choisir un compte" : "Aucun compte disponible"}
            </option>}
            {[...d.comptes]
              .sort((a, b) => a.numeroCompte.localeCompare(b.numeroCompte))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numeroCompte} — {c.libelleCompte}
                </option>
              ))}
          </select>
        </label>
      </div>
      {compte && (
        <p className="ledger-account-print print-only">
          Compte : {compte.numeroCompte} — {compte.libelleCompte}
        </p>
      )}

      {!compte && (
        <div className="error" role="alert">
          {d.comptes.length
            ? "Compte introuvable. Sélectionnez un compte disponible."
            : "Aucun compte disponible dans le registre."}
        </div>
      )}
      {gl && /^5161[0-9]{0,6}$/.test(compte.numeroCompte) && gl.soldeClotureCentimes < 0 && (
        <p className="tax-notice" role="status">
          <TriangleAlert size={18} />
          <span>Attention : le solde comptable de caisse est négatif ({formatMoney(gl.soldeClotureCentimes)}).
            Vérifiez les écritures concernées ; ce calcul ne confirme pas le montant de caisse réel.</span>
        </p>
      )}
      {gl && (
        <div className="ledger-grid">
          <div className="glass table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date comptable</th>
                  <th>N° d’écriture / Pièce</th>
                  <th>Libellé</th>
                  <th>Débit (DH)</th>
                  <th>Crédit (DH)</th>
                  <th>Solde courant (DH)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={5} className="muted">
                    Solde d’ouverture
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
                    <td>
                      <span className="mono">{numeroDefinitif(l.ecriture,
                        d.journaux.find((j) => j.id === l.ecriture.journalId))}</span>
                      <small className="muted block">Pièce : {l.ecriture.referencePiece}</small>
                      <EntryTraceability entry={l.ecriture} validatedEntries={validees}
                        journals={d.journaux} bounds={d.bornes} />
                    </td>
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
                  <th colSpan={3}>Totaux des mouvements</th>
                  <th className="mono">{formatMoney(gl.totalDebitCentimes)}</th>
                  <th className="mono">{formatMoney(gl.totalCreditCentimes)}</th>
                  <td />
                </tr>
                <tr>
                  <th colSpan={5}>
                    Solde de clôture ·{" "}
                    {gl.soldeClotureCentimes > 0
                      ? "Débiteur"
                      : gl.soldeClotureCentimes < 0
                        ? "Créditeur"
                        : "Soldé"}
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
            ledger={gl}
            journals={d.journaux}
            periodStart={d.bornes.debut}
            periodEnd={d.bornes.fin}
          />
        </div>
      )}
    </div>
  );
}
