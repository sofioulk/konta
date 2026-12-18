import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, Pencil } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { EntryDetail } from "@/components/accounting/EntryDetail";
import { useData } from "@/context/DataContext";
import { usePeriod, periodeVersBornes } from "@/context/PeriodContext";
import { formatDate, periodLabel } from "@/utils/dates";
import { formatAmount } from "@/utils/money";
import { filtrerEcritures, identificationEcriture, journalColor, statutEcriture, totaux } from "@/domain/selectors";

export default function ListeEcritures() {
  const d = useData();
  const { periode } = usePeriod();
  const [params, setParams] = useSearchParams();
  const requestedCode = params.get("journal");
  const code = d.journaux.some((journal) => journal.codeJournal === requestedCode) ? requestedCode : null;
  const [q, setQ] = useState("");
  const status = ["draft", "validated"].includes(params.get("statut")) ? params.get("statut") : "all";
  const statusLabel = { all: "Tous les statuts", draft: "Brouillons", validated: "Validées" }[status];
  const detailId = params.get("detail");
  const detail = d.ecritures.find((entry) => entry.id === detailId);
  const bounds = periodeVersBornes(periode);
  const periodEntries = d.ecritures.filter((e) =>
    e.dateEcriture >= bounds.debut && e.dateEcriture <= bounds.fin);
  const rows = filtrerEcritures(d.ecritures, d.comptes, d.journaux, bounds, code, status, q);
  const showDetail = (id) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    next.set("detail", id);
    return next;
  });
  const closeDetail = () => setParams((previous) => {
    const next = new URLSearchParams(previous);
    next.delete("detail");
    return next;
  });
  const setJournalFilter = (journalCode) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (journalCode) next.set("journal", journalCode);
    else next.delete("journal");
    return next;
  });
  const setStatusFilter = (value) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (value === "all") next.delete("statut");
    else next.set("statut", value);
    return next;
  });
  return (
    <div className="page entries-page">
      <PageHeader titre="Écritures"
        description={`${rows.length} écriture${rows.length === 1 ? "" : "s"} · ${periodLabel(periode)} · ${statusLabel}`}
      />
      {requestedCode && !code && <p className="muted" role="status">Journal inconnu : aucun filtre de journal appliqué.</p>}
      <div className="filters">
        <input className="input" aria-label="Rechercher une écriture"
          placeholder="Rechercher une écriture…" value={q}
          onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="group" aria-label="Statut des écritures">
          {[["all", "Toutes"], ["draft", "Brouillons"], ["validated", "Validées"]].map(([value, label]) => (
            <button key={value} aria-pressed={status === value} onClick={() => setStatusFilter(value)}>{label}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Filtrer par journal">
          <button aria-pressed={!code} onClick={() => setJournalFilter(null)}>Tous les journaux</button>
          {d.journaux.map((j) => (
            <button key={j.id} aria-pressed={code === j.codeJournal}
              onClick={() => setJournalFilter(j.codeJournal)}>{j.codeJournal} · {j.libelleJournal}</button>
          ))}
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead><tr><th>Date comptable</th><th>Identification</th><th>Pièce</th><th>Journal</th><th>Libellé</th><th>Statut</th><th>Débit (DH)</th><th>Crédit (DH)</th><th scope="col" className="entry-actions-column" data-noprint>Actions</th></tr></thead>
          <tbody>{rows.map((e) => {
            const j = d.journaux.find((x) => x.id === e.journalId);
            let t, erreurTotaux;
            try { t = totaux([e]); }
            catch (error) { erreurTotaux = error.message; }
            const draft = e.validatedAt === null;
            return <tr key={e.id}>
              <td className="mono">{formatDate(e.dateEcriture)}</td>
              <td><button type="button" className="text-btn mono entry-detail-link" aria-haspopup="dialog"
                onClick={() => showDetail(e.id)}>{identificationEcriture(e, j)}</button></td>
              <td>{e.referencePiece ?? "—"}</td>
              <td><span className="journal-badge" style={{ color: `color-mix(in srgb, ${journalColor(j?.codeJournal ?? "")} 50%, var(--text))` }}>{j?.codeJournal}</span></td>
              <td>{e.libelleEcriture}<small className="muted block">{e.lignes.length} lignes</small></td>
              <td>{statutEcriture(e, d.ecritures)}</td>
              {erreurTotaux ? <td colSpan={2} className="error" role="alert">
                Totaux indisponibles : {erreurTotaux}
              </td> : <>
                <td className="mono">{formatAmount(t.debitCentimes)}</td>
                <td className="mono">{formatAmount(t.creditCentimes)}</td>
              </>}
              <td className="entry-actions-column" data-noprint><div className="entry-actions">
                <button type="button" className="icon-btn" aria-haspopup="dialog"
                  aria-label={`Voir les détails de l’écriture ${e.id}`} title={`Voir les détails de l’écriture ${e.id}`}
                  onClick={() => showDetail(e.id)}><Eye size={16} aria-hidden="true" /></button>
                {draft && <Link className="icon-btn" aria-label={`Modifier le brouillon ${e.id}`}
                  title={`Modifier le brouillon ${e.id}`}
                  to={`/ecritures/${e.id}/modifier`}><Pencil size={16} aria-hidden="true" /></Link>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
        {!rows.length && <div className="empty">
          {periodEntries.length ? "Aucune écriture ne correspond aux filtres." : "Aucune écriture pour cette période."}
          {periodEntries.length > 0 && <p><Button onClick={() => { setQ(""); setParams({}); }}>Réinitialiser les filtres</Button></p>}
        </div>}
      </div>
      {detailId && (detail || d.fraicheur === "fresh") &&
        <EntryDetail key={detailId} entryId={detailId} fermer={closeDetail} />}
    </div>
  );
}
