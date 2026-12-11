import { useSearchParams } from "react-router-dom";
import { Printer, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { calculerGrandLivre } from "@/domain/ledger";
import { LedgerLifeline } from "@/components/charts/LedgerLifeline";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatMoney, formatAmount } from "@/utils/money";
import { contrepassationDirecte, numeroDefinitif } from "@/domain/selectors";
export default function GrandLivre() {
  const d = useRapports();
  const [params, setParams] = useSearchParams();
  if (d.etatRapport !== "valid")
    return <div className="page ledger-page"><ReportState rapport={d} /></div>;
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
        description={
          (compte
            ? compte.numeroCompte + " — " + compte.libelleCompte + " · "
            : "") + periodLabel(d.periode) + " · montants en DH · D : débiteur · C : créditeur"
        }
        actions={
          <>
            <label className="ledger-selector">
              <span className="sr-only">Compte</span>
              <select
                className="select"
                value={compte?.id ?? ""}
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
            <Button disabled={!gl} onClick={() => print()}>
              <Printer size={16} />
              Imprimer
            </Button>
          </>
        }
      />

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
          <span>Solde comptable de caisse négatif : {formatMoney(gl.soldeClotureCentimes)}.
            Vérifiez les mouvements enregistrés. La caisse physique n’a pas été vérifiée.</span>
        </p>
      )}
      {gl && (
        <div className="ledger-grid">
          <div className="glass table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Numéro définitif / Pièce</th>
                  <th>Libellé</th>
                  <th>Débit</th>
                  <th>Crédit</th>
                  <th>Solde courant</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={5} className="muted">
                    Solde avant période (solde d’ouverture)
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
                      <small className="muted block">Date de pièce : {formatDate(l.ecriture.datePiece)}</small>
                      {[
                        { label: "Contrepassation de",
                          entry: validees.find((entry) => entry.id === l.ecriture.contrepassationDeId) },
                        { label: "Contrepassation validée", entry: contrepassationDirecte(l.ecriture, validees) },
                      ].filter(({ entry }) => entry).map(({ label, entry }) => (
                        <small className="muted block" key={label}>
                          {label} : {numeroDefinitif(entry, d.journaux.find((item) => item.id === entry.journalId))}
                          {" · "}{formatDate(entry.dateEcriture)}
                          {(entry.dateEcriture < d.bornes.debut || entry.dateEcriture > d.bornes.fin) && " · hors période"}
                        </small>
                      ))}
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
                  <th colSpan={3}>Mouvements débiteurs / créditeurs</th>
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
            values={gl.lignes.length ? [
              gl.soldeOuvertureCentimes,
              ...gl.lignes.map((l) => l.soldeCentimes),
            ] : [gl.soldeOuvertureCentimes, gl.soldeClotureCentimes]}
          />
        </div>
      )}
    </div>
  );
}
