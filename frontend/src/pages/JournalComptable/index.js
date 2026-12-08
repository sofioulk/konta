import { Fragment, useState } from "react";
import { Printer, ChevronDown, CircleCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatAmount, formatMoney } from "@/utils/money";
import { journalColor, totaux } from "@/domain/selectors";
export default function JournalComptable() {
  const d = useRapports();
  const [closed, setClosed] = useState([]);
  if (d.etatRapport !== "valid")
    return <div className="page journal-book"><ReportState rapport={d} /></div>;
  return (
    <div className="page journal-book">
      <PageHeader
        titre="Journal comptable"
        description={"Ordre chronologique · " + periodLabel(d.periode)}
        actions={
          <Button onClick={() => print()}>
            <Printer size={15} />
            Imprimer
          </Button>
        }
      />
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th>Compte</th>
              <th>Libellé</th>
              <th>Débit</th>
              <th>Crédit</th>
            </tr>
          </thead>
          <tbody>
            {d.entries.map((e) => {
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
                        <strong className="mono">{e.numeroEcriture ?? e.referencePiece ?? `#${e.id}`}</strong>
                        <span
                          className="journal-badge"
                          style={{ color: journalColor(j?.codeJournal ?? "") }}
                        >
                          {j?.codeJournal}
                        </span>
                        <span>{e.libelleEcriture}</span>
                      </button>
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
                    <td>Total écriture</td>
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
                Totaux de la période <CircleCheck size={14} className="green" />
              </th>
              <th className="mono">{formatMoney(d.totaux.debitCentimes)}</th>
              <th className="mono">{formatMoney(d.totaux.creditCentimes)}</th>
            </tr>
          </tfoot>
        </table>
        {!d.entries.length && (
          <div className="empty">Aucune écriture sur la période.</div>
        )}
      </div>
    </div>
  );
}
