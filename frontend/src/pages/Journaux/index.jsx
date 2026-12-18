import { useState } from "react";
import { Link } from "react-router-dom";
import { LayoutGrid, List, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { formatMoney } from "@/utils/money";
import { periodLabel } from "@/utils/dates";
import { journalColor } from "@/domain/selectors";
export default function Journaux() {
  const d = useRapports();
  const [cards, setCards] = useState(true);
  if (d.etatRapport !== "valid")
    return <div className="page"><ReportState rapport={d} /></div>;
  const activite = d.activite;
  return (
    <div className="page">
      <PageHeader
        titre="Journaux"
        description={periodLabel(d.periode) + " · Écritures validées"}
        actions={
          <div className="segmented" role="group" aria-label="Présentation">
            <button aria-pressed={cards} onClick={() => setCards(true)}>
              <LayoutGrid size={14} />
              Cartes
            </button>
            <button aria-pressed={!cards} onClick={() => setCards(false)}>
              <List size={14} />
              Tableau
            </button>
          </div>
        }
      />
      {cards ? (
        <div className="journal-grid">
          {activite.map(({ journal: j, nombre, montantCentimes }) => (
            <Link
              className="journal-card glass spotlight"
              key={j.id}
              to={"/ecritures?journal=" + j.codeJournal + "&statut=validated"}
            >
              <div className="row-between">
                <span
                  className="journal-code"
                  style={{ color: `color-mix(in srgb, ${journalColor(j.codeJournal)} 50%, var(--text))` }}
                >
                  {j.codeJournal}
                </span>
                <span className="badge">{j.typeJournal}</span>
              </div>
              <h2>{j.libelleJournal}</h2>
              <div className="row-between">
                <span className="muted">
                  {nombre === 0 ? "Aucune écriture" : `${nombre} écriture${nombre > 1 ? "s" : ""}`}
                </span>
                <span><span className="muted">Total des débits </span><span className="mono">{formatMoney(montantCentimes)}</span></span>
              </div>
              <span className="journal-open">
                Voir les écritures <ArrowRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="glass table-wrap">
          <table className="journal-activity-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Journal</th>
                <th>Type</th>
                <th>Écritures</th>
                <th>Total des débits (DH)</th>
              </tr>
            </thead>
            <tbody>
              {activite.map(({ journal: j, nombre, montantCentimes }) => (
                <tr key={j.id}>
                  <td>
                    <Link
                      className="text-btn mono"
                      to={"/ecritures?journal=" + j.codeJournal + "&statut=validated"}
                    >
                      {j.codeJournal}
                    </Link>
                  </td>
                  <td>{j.libelleJournal}</td>
                  <td>{j.typeJournal}</td>
                  <td>{nombre === 0 ? "Aucune" : nombre}</td>
                  <td className="mono">{formatMoney(montantCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
