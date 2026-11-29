import { useState } from "react";
import { Printer, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useRapports } from "@/hooks/useRapports";
import { formatAmount } from "@/utils/money";
import { periodLabel } from "@/utils/dates";
export default function Balance() {
  const d = useRapports(),
    [classe, setClasse] = useState("Toutes"),
    [hide, setHide] = useState(false),
    rows = d.comptes
      .map(
        (c) =>
          d.balance.lignes.find((l) => l.compte.id === c.id) ?? {
            compte: c,
            soldeInitialCentimes: 0,
            mouvementDebitCentimes: 0,
            mouvementCreditCentimes: 0,
            soldeDebiteurCentimes: 0,
            soldeCrediteurCentimes: 0,
          },
      )
      .filter(
        (l) =>
          (classe === "Toutes" || l.compte.numeroCompte.startsWith(classe)) &&
          (!hide ||
            l.soldeInitialCentimes ||
            l.mouvementDebitCentimes ||
            l.mouvementCreditCentimes),
      )
      .sort((a, b) =>
        a.compte.numeroCompte.localeCompare(b.compte.numeroCompte),
      ),
    sum = (k) => rows.reduce((s, l) => s + l[k], 0),
    amount = (v) => (v ? formatAmount(v) : "—");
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
      <div className="filters">
        <div className="chips">
          {["Toutes", "3", "4", "5", "6", "7"].map((c) => (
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
          Masquer les comptes à zéro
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
              <th colSpan={2}>Totaux</th>
              <th className="mono">
                {amount(rows.reduce((s, l) => s + l.soldeInitialCentimes, 0))}
              </th>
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
