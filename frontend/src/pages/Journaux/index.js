import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGrid, List, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ReportState } from "@/components/ui/StateView";
import { useRapports } from "@/hooks/useRapports";
import { formatMoney } from "@/utils/money";
import { periodLabel } from "@/utils/dates";
import { journalColor } from "@/domain/selectors";
export default function Journaux() {
  const d = useRapports();
  const nav = useNavigate();
  const [cards, setCards] = useState(true);
  if (d.etatRapport !== "valid")
    return <div className="page"><ReportState rapport={d} /></div>;
  const activite = d.activite;
  return (
    <div className="page">
      <PageHeader
        titre="Journaux"
        description={
          "Activité sur " +
          periodLabel(d.periode) +
          " · écritures validées uniquement · cliquez un journal pour voir ses écritures"
        }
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
            <button
              className="journal-card glass spotlight"
              key={j.id}
              onClick={() => nav("/ecritures?journal=" + j.codeJournal + "&statut=validated")}
            >
              <div className="row-between">
                <span
                  className="journal-code"
                  style={{ color: journalColor(j.codeJournal) }}
                >
                  {j.codeJournal}
                </span>
                <span className="badge">{j.typeJournal}</span>
              </div>
              <h2>{j.libelleJournal}</h2>
              <div className="row-between">
                <span className="muted">
                  {nombre} écriture{nombre > 1 ? "s" : ""}
                </span>
                <span className="mono">{formatMoney(montantCentimes)}</span>
              </div>
              <span className="journal-open">
                Voir les écritures <ArrowRight size={14} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="glass table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Journal</th>
                <th>Type</th>
                <th>Écritures</th>
                <th>Volume</th>
              </tr>
            </thead>
            <tbody>
              {activite.map(({ journal: j, nombre, montantCentimes }) => (
                <tr key={j.id}>
                  <td>
                    <button
                      className="text-btn mono"
                      onClick={() => nav("/ecritures?journal=" + j.codeJournal + "&statut=validated")}
                    >
                      {j.codeJournal}
                    </button>
                  </td>
                  <td>{j.libelleJournal}</td>
                  <td>{j.typeJournal}</td>
                  <td>{nombre}</td>
                  <td>{formatMoney(montantCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
