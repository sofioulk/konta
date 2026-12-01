import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { formatMoney } from "@/utils/money";
import { formatDate } from "@/utils/dates";
import { traduireErreur } from "@/services/errors";
export function EntryDetail({ entry, fermer }) {
  const data = useData(),
    nav = useNavigate(),
    [confirm, setConfirm] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Dialog titre={entry.reference} fermer={fermer}>
      <p className="muted">
        {formatDate(entry.dateEcriture)} ·{" "}
        {data.journaux.find((j) => j.id === entry.journalId)?.libelleJournal}
      </p>
      <p>{entry.libelleEcriture}</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Compte</th>
              <th>Débit</th>
              <th>Crédit</th>
            </tr>
          </thead>
          <tbody>
            {entry.lignes.map((l) => (
              <tr key={l.id}>
                <td>
                  {data.comptes.find((c) => c.id === l.compteId)?.numeroCompte}
                </td>
                <td>{formatMoney(l.debitCentimes)}</td>
                <td>{formatMoney(l.creditCentimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer className="actions">
        {confirm ? (
          <>
            <span>Supprimer définitivement cette écriture ?</span>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await data.supprimer(entry.id);
                  fermer();
                } catch (e) {
                  setError(traduireErreur(e).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirmer
            </Button>
            <Button onClick={() => setConfirm(false)}>Annuler</Button>
          </>
        ) : (
          <>
            <Button onClick={() => setConfirm(true)}>Supprimer</Button>
            <Button
              variant="primary"
              onClick={() => {
                fermer();
                nav("/ecritures/" + entry.id + "/modifier");
              }}
            >
              Modifier l’écriture
            </Button>
          </>
        )}
      </footer>
    </Dialog>
  );
}
