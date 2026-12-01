import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { EntryDetail } from "@/components/accounting/EntryDetail";
import { useRapports } from "@/hooks/useRapports";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatAmount, formatMoney } from "@/utils/money";
import { journalColor, totaux } from "@/domain/selectors";
export default function Liste() {
  const d = useRapports(),
    [params, setParams] = useSearchParams(),
    code = params.get("journal"),
    [q, setQ] = useState(""),
    [detail, setDetail] = useState(null),
    rows = d.entries
      .filter(
        (e) =>
          (!code ||
            d.journaux.find((j) => j.id === e.journalId)?.codeJournal ===
              code) &&
          (!q ||
            (
              e.reference +
              " " +
              e.libelleEcriture +
              " " +
              e.lignes
                .map(
                  (l) =>
                    d.comptes.find((c) => c.id === l.compteId)?.numeroCompte,
                )
                .join(" ")
            )
              .toLowerCase()
              .includes(q.toLowerCase())),
      )
      .reverse(),
    total = totaux(rows);
  return (
    <div className="page entries-page">
      <PageHeader
        titre="Écritures"
        description={
          rows.length +
          " écriture" +
          (rows.length > 1 ? "s" : "") +
          " · " +
          periodLabel(d.periode)
        }
        actions={
          <Link className="btn btn-primary" to="/ecritures/nouvelle">
            <Plus size={16} />
            Nouvelle écriture
          </Link>
        }
      />
      <div className="filters">
        <input
          className="input"
          aria-label="Rechercher une écriture"
          placeholder="Référence, libellé, compte…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="chips">
          <button aria-pressed={!code} onClick={() => setParams({})}>
            Tous
          </button>
          {d.journaux.map((j) => (
            <button
              key={j.id}
              aria-pressed={code === j.codeJournal}
              onClick={() => setParams({ journal: j.codeJournal })}
            >
              {j.codeJournal} · {j.libelleJournal}
            </button>
          ))}
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Référence</th>
              <th>Journal</th>
              <th>Libellé</th>
              <th>Débit</th>
              <th>Crédit</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const j = d.journaux.find((x) => x.id === e.journalId),
                t = totaux([e]);
              return (
                <tr key={e.id}>
                  <td className="mono">{formatDate(e.dateEcriture)}</td>
                  <td>
                    <button
                      className="text-btn mono"
                      onClick={() => setDetail(e)}
                    >
                      {e.reference}
                    </button>
                  </td>
                  <td>
                    <span
                      className="journal-badge"
                      style={{ color: journalColor(j?.codeJournal ?? "") }}
                    >
                      {j?.codeJournal}
                    </span>
                  </td>
                  <td>
                    {e.libelleEcriture}
                    <small className="muted block">
                      {e.lignes.length} lignes
                    </small>
                  </td>
                  <td className="mono">{formatAmount(t.debitCentimes)}</td>
                  <td className="mono">{formatAmount(t.creditCentimes)}</td>
                  <td>
                    <Link
                      className="icon-btn"
                      aria-label={"Modifier " + e.reference}
                      to={"/ecritures/" + e.id + "/modifier"}
                    >
                      <Pencil size={16} />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={4}>Totaux</th>
              <th>{formatMoney(total.debitCentimes)}</th>
              <th>{formatMoney(total.creditCentimes)}</th>
              <th />
            </tr>
          </tfoot>
        </table>
        {!rows.length && (
          <div className="empty">
            Aucune écriture ne correspond à ces critères.
            <p>
              <Button
                onClick={() => {
                  setQ("");
                  setParams({});
                }}
              >
                Réinitialiser les filtres
              </Button>
            </p>
          </div>
        )}
      </div>
      {detail && <EntryDetail entry={detail} fermer={() => setDetail(null)} />}
    </div>
  );
}
