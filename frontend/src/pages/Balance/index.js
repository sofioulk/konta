import { useEffect, useId, useState } from "react";
import { Info, Printer } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { formatAmount, additionnerCentimes } from "@/utils/money";
import { periodLabel } from "@/utils/dates";
import "./filters.css";

function EmptyAccountsInfo({ id }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);

  return (
    <span
      className="balance-empty-info"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <button
        type="button"
        className="balance-empty-info-button"
        aria-label="À propos des comptes vides"
        aria-describedby={id}
        onClick={() => setOpen(true)}
      >
        <Info size={15} aria-hidden="true" />
      </button>
      <span id={id} role="tooltip" className="balance-empty-tooltip" hidden={!open}>
        <span className="balance-empty-tooltip-content">
          Masque les comptes sans solde ni mouvement sur la période sélectionnée.
        </span>
      </span>
    </span>
  );
}

export default function Balance() {
  const d = useRapports();
  const [classe, setClasse] = useState("Toutes");
  const [hide, setHide] = useState(false);
  const emptyAccountsInfoId = useId();
  if (d.etatRapport !== "valid")
    return <div className="page balance-page"><PageHeader titre="Balance générale" /><ReportState rapport={d} /></div>;
  const classes = [
    ...new Set(d.comptes.map((compte) => compte.numeroCompte[0])),
  ].sort();
  const hasOpening = d.balance.lignes.some((ligne) => ligne.soldeInitialCentimes !== 0);
  const hasMovements = d.balance.totalDebitCentimes !== 0 || d.balance.totalCreditCentimes !== 0;
  const hasActivity = hasOpening || hasMovements;
  const globalStatus = !d.balance.equilibree ? "anomalie comptable" :
    hasActivity ? "débits = crédits" : "aucune activité comptable ni solde initial";
  const rows = d.balance.lignes
    .filter(
      (ligne) =>
        (classe === "Toutes" || ligne.compte.numeroCompte.startsWith(classe)) &&
        (!hide ||
          ligne.soldeInitialCentimes ||
          ligne.mouvementDebitCentimes ||
          ligne.mouvementCreditCentimes),
    )
    .sort((a, b) => a.compte.numeroCompte.localeCompare(b.compte.numeroCompte));
  const sum = (value) =>
    rows.reduce((total, ligne) => additionnerCentimes(total, value(ligne)), 0);
  const amount = (value) => (value ? formatAmount(value) : "—");
  return (
    <div className="page balance-page">
      <PageHeader
        titre="Balance générale"
        description={periodLabel(d.periode) + " · montants en DH"}
        actions={
          <Button onClick={() => print()}>
            <Printer size={16} />
            Imprimer
          </Button>
        }
      />
      <p className="balance-print-scope">
        Périmètre :{" "}
        {classe === "Toutes" ? "toutes les classes" : `classe ${classe}`}
        {hide
          ? " · comptes sans solde ni mouvement masqués"
          : " · tous les comptes"}
        . Équilibre global : {globalStatus}.
        {(classe !== "Toutes" || hide) && " Les sous-totaux filtrés ne permettent pas de vérifier l’équilibre général."}
      </p>
      {hasOpening && !hasMovements && <p className="muted" role="status">
        Aucun mouvement sur la période. Les soldes d’ouverture sont reportés.
      </p>}
      <div className="filters balance-filters">
        <div className="chips" role="group" aria-label="Filtrer par classe comptable">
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
        <div className="balance-empty-filter">
          <label className="zero-toggle">
            <input
              type="checkbox"
              role="switch"
              aria-describedby={emptyAccountsInfoId}
              checked={hide}
              onChange={(e) => setHide(e.target.checked)}
            />{" "}
            Masquer les comptes vides
          </label>
          <EmptyAccountsInfo id={emptyAccountsInfoId} />
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th rowSpan={2} scope="col">N° de compte</th>
              <th rowSpan={2} scope="col">Libellé</th>
              <th colSpan={2} scope="colgroup">Solde initial</th>
              <th colSpan={2} scope="colgroup">Mouvements</th>
              <th colSpan={2} scope="colgroup">Solde final</th>
            </tr>
            <tr>
              <th scope="col">Débit</th>
              <th scope="col">Crédit</th>
              <th scope="col">Débit</th>
              <th scope="col">Crédit</th>
              <th scope="col">Débit</th>
              <th scope="col">Crédit</th>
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
                <td className="mono">{amount(Math.max(l.soldeInitialCentimes, 0))}</td>
                <td className="mono">{amount(Math.max(-l.soldeInitialCentimes, 0))}</td>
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
                {classe === "Toutes" && !hide ? "Totaux" : "Sous-totaux"}
                {classe !== "Toutes" ? ` · classe ${classe}` : " · toutes les classes"}
                {hide ? " · comptes avec solde ou mouvement" : ""}
              </th>
              <th className="mono">{formatAmount(sum((l) => Math.max(l.soldeInitialCentimes, 0)))}</th>
              <th className="mono">{formatAmount(sum((l) => Math.max(-l.soldeInitialCentimes, 0)))}</th>
              {[
                "mouvementDebitCentimes",
                "mouvementCreditCentimes",
                "soldeDebiteurCentimes",
                "soldeCrediteurCentimes",
              ].map((k) => (
                <th key={k} className="mono">
                  {formatAmount(sum((l) => l[k]))}
                </th>
              ))}
            </tr>
          </tfoot>
        </table>
        {!rows.length && (
          <div className="empty">Aucun compte ne correspond aux filtres.</div>
        )}
      </div>
    </div>
  );
}
