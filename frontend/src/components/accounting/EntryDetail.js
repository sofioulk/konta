import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
import { currentSessionGeneration } from "@/services/api/httpClient";
import { contrepassationDirecte, identificationEcriture, numeroDefinitif, statutEcriture, totaux } from "@/domain/selectors";
export function EntryDetail({ entry, entryId = entry?.id, fermer }) {
  return <EntryDetailSession key={entryId ?? "missing"} entryId={entryId} fermer={fermer} />;
}
function EntryDetailSession({ entryId, fermer }) {
  const data = useData(),
    nav = useNavigate(),
    [, setParams] = useSearchParams(),
    [confirm, setConfirm] = useState(null),
    [reviewedRevision, setReviewedRevision] = useState(null),
    [confirmedEntry, setConfirmedEntry] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const generation = useRef(currentSessionGeneration()).current;
  const active = () => mounted.current && generation === currentSessionGeneration();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const registered = data.ecritures.find((candidate) => candidate.id === entryId);
  const current = data.fraicheur === "fresh" ? registered : confirmedEntry ?? registered;
  const close = () => { if (!inFlight.current) fermer(); };
  const dialogProps = { fermer: close, fermetureBloquee: busy, suspendu: data.fraicheur !== "fresh" };
  const draft = current?.validatedAt === null;
  const missingDocument = !current?.referencePiece?.trim() || !current?.datePiece;
  const journal = data.journaux.find((j) => j.id === current?.journalId);
  const original = data.ecritures.find((candidate) => candidate.id === current?.contrepassationDeId);
  const reversal = current ? contrepassationDirecte(current, data.ecritures) : null;
  const title = !current ? "Écriture indisponible" : identificationEcriture(current, journal);
  const canAct = !busy && !data.actualisation && !data.mutationEnCours && !data.reviewRequired && data.fraicheur === "fresh";
  if (!current) return <Dialog titre={title} {...dialogProps}><p role="alert">Cette écriture est absente du registre actuel.</p></Dialog>;
  let total, erreurTotaux;
  try { total = totaux([current]); }
  catch (error) { erreurTotaux = error.message; }
  const startConfirmation = (action) => {
    if (!active() || inFlight.current || !canAct) return;
    setReviewedRevision(current.revision);
    setConfirm(action);
    setError("");
  };
  const openRelated = (id) => {
    if (!active() || inFlight.current || data.mutationEnCours) return;
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("detail", id);
      return next;
    });
  };
  const submit = async () => {
    if (!active() || inFlight.current || !canAct || reviewedRevision !== current.revision ||
        !["delete", "validate"].includes(confirm)) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (confirm === "delete") {
        await data.supprimerEcriture(current.id, reviewedRevision);
        if (active()) fermer();
      } else if (confirm === "validate") {
        const validated = await data.validerEcriture(current.id, reviewedRevision);
        if (!active()) return;
        setConfirmedEntry(validated);
        setConfirm(null);
      }
    } catch (e) {
      if (!active()) return;
      const failure = traduireErreur(e);
      setError(lireErreurFormulaire(e).message);
      setConfirm(null);
      if ([404, 409, 412].includes(failure.statut)) {
        try { await data.rafraichir(); } catch { /* Retry through the register banner. */ }
      }
    } finally {
      inFlight.current = false;
      if (active()) setBusy(false);
    }
  };
  return (
    <Dialog titre={title} {...dialogProps}>
      <p className="muted">
        Date comptable : {formatDate(current.dateEcriture)} · {journal?.libelleJournal}
      </p>
      <p className="muted">{current.referencePiece ? `Pièce : ${current.referencePiece}` : "Sans référence de pièce"}
        {current.datePiece ? ` · Date de pièce : ${formatDate(current.datePiece)}` : " · Date de pièce non renseignée"}</p>
      <p className="muted">{statutEcriture(current, data.ecritures)} · {draft ? "non comptabilisé" : "non modifiable"}</p>
      {current.validatedAt !== null && <p className="muted">Numéro définitif : {numeroDefinitif(current, journal)} · Validée le {formatDate(current.validatedAt)}</p>}
      {original && <p className="muted">Écriture d’origine : <Button type="button" disabled={busy || data.mutationEnCours} onClick={() => openRelated(original.id)}>
        {numeroDefinitif(original, data.journaux.find((item) => item.id === original.journalId))}
      </Button></p>}
      {reversal && <p className="muted">Contrepassation {reversal.validatedAt === null ? "en cours" : "validée"} :
        <Button type="button" disabled={busy || data.mutationEnCours} onClick={() => openRelated(reversal.id)}>
          {reversal.validatedAt === null ? "Voir le brouillon" :
            numeroDefinitif(reversal, data.journaux.find((item) => item.id === reversal.journalId))}
        </Button></p>}
      <p>{current.libelleEcriture}</p>
      {erreurTotaux ? <p className="error" role="alert">Totaux indisponibles : {erreurTotaux}</p> : <div className="table-wrap">
        <table className="entry-detail-table">
          <thead>
            <tr>
              <th>Compte</th>
              <th>Débit</th>
              <th>Crédit</th>
            </tr>
          </thead>
          <tbody>
            {current.lignes.map((l) => (
              <tr key={l.id}>
                <td>
                  {(() => { const c = data.comptes.find((c) => c.id === l.compteId); return c ? `${c.numeroCompte} — ${c.libelleCompte}` : "Compte indisponible"; })()}
                </td>
                <td className="mono">{formatMoney(l.debitCentimes)}</td>
                <td className="mono">{formatMoney(l.creditCentimes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th>Total</th><th className="mono">{formatMoney(total.debitCentimes)}</th><th className="mono">{formatMoney(total.creditCentimes)}</th></tr></tfoot>
        </table>
      </div>}
      {draft && missingDocument && (
        <p role="status">Pour valider, renseignez {[
          !current.referencePiece?.trim() && "la référence de pièce",
          !current.datePiece && "la date de pièce",
        ].filter(Boolean).join(" et ")} dans le formulaire de modification.</p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {confirm && reviewedRevision !== current.revision && (
        <p role="alert" className="error">Cette écriture a changé. Examinez les détails actuels, puis demandez une nouvelle confirmation.</p>
      )}
      {data.reviewRequired && data.fraicheur === "fresh" && (
        <Button type="button" onClick={data.confirmerRevue}>
          J’ai vérifié les données actualisées
        </Button>
      )}
      <footer className="actions">
        {draft && confirm ? (
          <>
            <span>{confirm === "validate"
              ? "Après validation, cette écriture recevra un numéro définitif et ne pourra plus être modifiée ni supprimée."
              : "Supprimer définitivement cette écriture ?"}</span>
            <Button
              className={confirm === "delete" ? "rose" : undefined}
              disabled={!canAct || reviewedRevision !== current.revision || (confirm === "validate" && missingDocument)}
              onClick={submit}
            >
              {confirm === "validate" ? "Confirmer la validation" : "Confirmer la suppression"}
            </Button>
            <Button disabled={busy} onClick={() => { if (!inFlight.current) setConfirm(null); }}>Annuler</Button>
          </>
        ) : draft ? (
          <>
            <Button className="rose" disabled={!canAct} onClick={() => startConfirmation("delete")}>Supprimer</Button>
            <Button
              variant="primary"
              disabled={!canAct}
              onClick={() => {
                if (!active() || inFlight.current || !canAct) return;
                fermer();
                nav("/ecritures/" + current.id + "/modifier");
              }}
            >
              {missingDocument ? "Renseigner les informations de la pièce" : "Modifier l’écriture"}
            </Button>
            {!missingDocument && <Button disabled={!canAct} onClick={() => startConfirmation("validate")}>Valider l’écriture</Button>}
          </>
        ) : !reversal && <Button disabled={!canAct} onClick={() => {
          if (!active() || inFlight.current || !canAct) return;
          nav(`/ecritures/${current.id}/contrepasser`);
        }}>Contrepasser</Button>}
      </footer>
    </Dialog>
  );
}
