import { useState } from "react";
import { Printer, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { formatAmount, additionnerCentimes } from "@/utils/money";
import { periodLabel } from "@/utils/dates";
export default function Balance() {
  const d = useRapports();
  const [classe, setClasse] = useState("Toutes");
  const [hide, setHide] = useState(false);
  if (d.etatRapport !== "valid")
    return <div className="page balance-page"><ReportState rapport={d} /></div>;
  const classes = [
    ...new Set(d.comptes.map((compte) => compte.numeroCompte[0])),
  ].sort();
  const rows = d.comptes
    .map(
      (compte) =>
        d.balance.lignes.find((ligne) => ligne.compte.id === compte.id) ?? {
          compte,
          soldeInitialCentimes: 0,
          mouvementDebitCentimes: 0,
          mouvementCreditCentimes: 0,
          soldeDebiteurCentimes: 0,
          soldeCrediteurCentimes: 0,
        },
    )
    .filter(
      (ligne) =>
        (classe === "Toutes" || ligne.compte.numeroCompte.startsWith(classe)) &&
        (!hide ||
          ligne.soldeInitialCentimes ||
          ligne.mouvementDebitCentimes ||
          ligne.mouvementCreditCentimes),
    )
    .sort((a, b) => a.compte.numeroCompte.localeCompare(b.compte.numeroCompte));
  const sum = (key) =>
    rows.reduce((total, ligne) => additionnerCentimes(total, ligne[key]), 0);
  const amount = (value) => (value ? formatAmount(value) : "—");
  return (
    <div className="page balance-page">
      <PageHeader
        titre="Balance générale"
        description={periodLabel(d.periode) + " · montants en DH"}
        actions={
          <>
            <span
              className={d.balance.equilibree ? "integrity badge" : "error"}
              role="status"
            >
              <ShieldCheck size={16} />
              {d.balance.equilibree
                ? "Balance équilibrée"
                : "Anomalie comptable"}
            </span>
            <Button onClick={() => print()}>
              <Printer size={16} />
              Imprimer
            </Button>
          </>
        }
      />
      <p className="balance-print-scope">
        Portée :{" "}
        {classe === "Toutes" ? "toutes les classes" : `classe ${classe}`}
        {hide
          ? " · comptes avec mouvement ou solde initial"
          : " · tous les comptes"}
        . Les sous-totaux filtrés ne sont pas un contrôle global d’équilibre.
      </p>
      <div className="filters">
        <div className="chips">
          {["Toutes", ...classes].map((c) => (
            <button
              key={c}
              aria-pressed={classe === c}
              onClick={() => setClasse(c)}
            >
              {c === "Toutes" ? "Toutes les classes" : "Classe " + c}
            </button>
          ))}
        </div>
        <label className="zero-toggle">
          <input
            type="checkbox"
            role="switch"
            checked={hide}
            onChange={(e) => setHide(e.target.checked)}
          />{" "}
          Masquer les comptes inactifs
        </label>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th>Numéro</th>
              <th>Libellé</th>
              <th>Solde initial</th>
              <th>Total débit</th>
              <th>Total crédit</th>
              <th>Solde débiteur</th>
              <th>Solde créditeur</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr
                key={l.compte.id}
                className={
                  !l.soldeInitialCentimes &&
                  !l.mouvementDebitCentimes &&
                  !l.mouvementCreditCentimes
                    ? "zero-row"
                    : ""
                }
              >
                <td className="mono">{l.compte.numeroCompte}</td>
                <td>{l.compte.libelleCompte}</td>
                <td className="mono">
                  {amount(Math.abs(l.soldeInitialCentimes))}
                  {l.soldeInitialCentimes
                    ? l.soldeInitialCentimes > 0
                      ? " D"
                      : " C"
                    : ""}
                </td>
                <td className="mono">{amount(l.mouvementDebitCentimes)}</td>
                <td className="mono">{amount(l.mouvementCreditCentimes)}</td>
                <td className="mono">{amount(l.soldeDebiteurCentimes)}</td>
                <td className="mono">{amount(l.soldeCrediteurCentimes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>
                Totaux{classe !== "Toutes" ? ` · classe ${classe}` : ""}
                {hide ? " · comptes actifs" : ""}
              </th>
              <th className="mono">{amount(sum("soldeInitialCentimes"))}</th>
              {[
                "mouvementDebitCentimes",
                "mouvementCreditCentimes",
                "soldeDebiteurCentimes",
                "soldeCrediteurCentimes",
              ].map((k) => (
                <th key={k} className="mono">
                  {formatAmount(sum(k))}
                </th>
              ))}
            </tr>
          </tfoot>
        </table>
        {!rows.length && (
          <div className="empty">Aucun compte ne correspond aux filtres.</div>
        )}
      </div>
      <div hidden={d.balance.equilibree} className="error" role="status">
        <ShieldCheck size={16} />
        {d.balance.equilibree
          ? "Contrôle d’intégrité : débits = crédits et soldes débiteurs = soldes créditeurs."
          : "Anomalie comptable : " +
            d.balance.ecrituresDesequilibrees.join(", ")}
      </div>
    </div>
  );
}
