import { Fragment, useState } from "react";
import { Printer, ChevronDown, ChevronsDown, ChevronsUp, CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { EntryTraceability } from "@/components/accounting/EntryTraceability";
import { useRapports } from "@/hooks/useRapports";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatAmount, formatMoney } from "@/utils/money";
import { journalColor, numeroDefinitif, totaux } from "@/domain/selectors";
export default function JournalComptable() {
  const d = useRapports();
  const [closed, setClosed] = useState([]);
  const [journalId, setJournalId] = useState("");
  if (d.etatRapport !== "valid")
    return <div className="page journal-book"><PageHeader titre="Journal comptable" /><ReportState rapport={d} /></div>;
  const journal = d.journaux.find((j) => j.id === journalId);
  const entries = journal ? d.entries.filter((e) => e.journalId === journal.id) : d.entries;
  const displayedIds = new Set(entries.map((entry) => entry.id));
  const total = totaux(entries);
  const scope = journal ? `${journal.codeJournal} · ${journal.libelleJournal}` : "Tous les journaux";
  const validees = d.ecritures.filter((entry) => entry.validatedAt !== null);
  return (
    <div className="page journal-book">
      <PageHeader
        titre="Journal comptable"
        description={`Ordre chronologique · ${periodLabel(d.periode)} · ${scope}`}
        actions={
          <Button onClick={() => print()}>
            <Printer size={15} />
            Imprimer
          </Button>
        }
      />
      <div className="filters row-between" data-noprint>
        <div className="chips" role="group" aria-label="Filtrer par journal">
          <button type="button" aria-pressed={!journal} onClick={() => setJournalId("")}>
            Tous les journaux
          </button>
          {d.journaux.map((j) => (
            <button type="button" key={j.id} aria-pressed={journal?.id === j.id}
              onClick={() => setJournalId(j.id)}>
              {j.codeJournal} · {j.libelleJournal}
            </button>
          ))}
        </div>
        <div className="actions" role="group" aria-label="Affichage des écritures">
          <button type="button" className="icon-btn" disabled={!entries.length}
            aria-label="Tout déplier" title="Tout déplier"
            onClick={() => setClosed((ids) => ids.filter((id) => !displayedIds.has(id)))}>
            <ChevronsDown size={16} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn" disabled={!entries.length}
            aria-label="Tout replier" title="Tout replier"
            onClick={() => setClosed((ids) => [...new Set([...ids, ...displayedIds])])}>
            <ChevronsUp size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th>N° de compte</th>
              <th>Libellé</th>
              <th>Débit (DH)</th>
              <th>Crédit (DH)</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const j = d.journaux.find((j) => j.id === e.journalId),
                t = totaux([e]),
                isClosed = closed.includes(e.id);
              return (
                <Fragment key={e.id}>
                  <tr className="journal-group">
                    <td colSpan={4}>
                      <button
                        className="journal-toggle"
                        aria-expanded={!isClosed}
                        onClick={() =>
                          setClosed((ids) =>
                            isClosed
                              ? ids.filter((id) => id !== e.id)
                              : [...ids, e.id],
                          )
                        }
                      >
                        <ChevronDown
                          size={15}
                          style={{
                            transform: isClosed ? "rotate(-90deg)" : undefined,
                          }}
                        />
                        <strong className="mono">
                          {formatDate(e.dateEcriture)}
                        </strong>
                        <strong className="mono">{numeroDefinitif(e, j)}</strong>
                        <span
                          className="journal-badge"
                          style={{ color: `color-mix(in srgb, ${journalColor(j?.codeJournal ?? "")} 50%, var(--text))` }}
                        >
                          {j?.codeJournal}
                        </span>
                        <span>Pièce : {e.referencePiece}</span>
                        <span>{e.libelleEcriture}</span>
                      </button>
                      <div className="muted" style={{ padding: "0 18px 12px" }}>
                        <EntryTraceability entry={e} validatedEntries={validees}
                          journals={d.journaux} bounds={d.bornes} className="block" />
                      </div>
                    </td>
                  </tr>
                  {[...e.lignes].sort((a, b) => a.ordre - b.ordre).map((l) => {
                    const c = d.comptes.find((c) => c.id === l.compteId);
                    return (
                      <tr
                        key={l.id}
                        className={
                          "journal-line " +
                          (isClosed ? "collapsed-line " : "") +
                          (l.creditCentimes ? "credit-line" : "")
                        }
                      >
                        <td className="mono">{c?.numeroCompte}</td>
                        <td>{c?.libelleCompte}</td>
                        <td className="mono">
                          {l.debitCentimes ? formatAmount(l.debitCentimes) : ""}
                        </td>
                        <td className="mono">
                          {l.creditCentimes
                            ? formatAmount(l.creditCentimes)
                            : ""}
                        </td>
                      </tr>
                    );
                  })}
                  <tr
                    className={
                      "journal-subtotal " + (isClosed ? "collapsed-line" : "")
                    }
                  >
                    <td />
                    <td>Total de l’écriture</td>
                    <td className="mono">{formatAmount(t.debitCentimes)}</td>
                    <td className="mono">{formatAmount(t.creditCentimes)}</td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <th>
                Totaux de la période · {scope}{" "}
                {entries.length > 0 && total.debitCentimes === total.creditCentimes && (
                  <CircleCheck size={14} className="green" aria-label="Débits et crédits égaux pour la sélection" />
                )}
              </th>
              <th className="mono">{formatMoney(total.debitCentimes)}</th>
              <th className="mono">{formatMoney(total.creditCentimes)}</th>
            </tr>
          </tfoot>
        </table>
        {!entries.length && (
          <div className="empty">{d.entries.length
            ? "Aucune écriture validée ne correspond au journal sélectionné pour cette période."
            : "Aucune écriture validée pour cette période."}</div>
        )}
      </div>
    </div>
  );
}
