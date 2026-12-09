import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookText, Lock, Plus, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
import { typePourNumero, typesCompte, utilisationCompte } from "@/domain/selectors";
export default function Comptes() {
  const formRef = useRef(null);
  const focusValidation = useRef(false);
  const actionInFlight = useRef(false);
  const d = useData(),
    nav = useNavigate(),
    [q, setQ] = useState(""),
    [type, setType] = useState("Tous"),
    [sort, setSort] = useState("numeroCompte"),
    [selected, setSelected] = useState(null),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState({}),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [conflict, setConflict] = useState(false),
    [pendingClose, setPendingClose] = useState(false),
    protections = new Map(d.comptes.map((compte) => [compte.id, utilisationCompte(compte, d.ecritures)])),
    original = selected?.id ? d.comptes.find((c) => c.id === selected.id) : null,
    protection = original ? protections.get(original.id) : null,
    typeDerive = typePourNumero(selected?.numeroCompte),
    numeroVerrouille = Boolean(selected?.id && (!original || protection.numeroVerrouille)),
    libelleVerrouille = Boolean(selected?.id && (!original || protection.libelleVerrouille)),
    peutEnregistrer = Boolean(selected && (!selected.id || original) && !pendingClose &&
      (!selected.id || selected.numeroCompte !== original?.numeroCompte ||
        selected.libelleCompte.trim() !== original?.libelleCompte) &&
      !(numeroVerrouille && libelleVerrouille) &&
      (!numeroVerrouille || selected.numeroCompte === original?.numeroCompte) &&
      (!libelleVerrouille || selected.libelleCompte.trim() === original?.libelleCompte)),
    peutSupprimer = Boolean(original && !pendingClose && !protection.suppressionVerrouillee),
    rows = d.comptes
      .filter(
        (c) =>
          (type === "Tous" || c.typeCompte === type) &&
          (c.numeroCompte + " " + c.libelleCompte)
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort((a, b) => a[sort].localeCompare(b[sort], "fr"));
  useEffect(() => {
    if (focusValidation.current) {
      const target =
        formRef.current?.querySelector(
          '[aria-invalid="true"]:not(:disabled)',
        ) ?? formRef.current?.querySelector('[role="alert"]');
      target?.focus();
      focusValidation.current = false;
    }
  }, [fieldErrors, error]);
  useEffect(() => {
    setConfirm(false);
  }, [original?.numeroCompte, original?.libelleCompte, protection?.lignes]);
  useEffect(() => {
    if (pendingClose && d.fraicheur === "fresh" && !d.reviewRequired) {
      setSelected(null);
      setPendingClose(false);
    }
  }, [pendingClose, d.fraicheur, d.reviewRequired]);
  const save = async (e) => {
    e.preventDefault();
    if (!peutEnregistrer || actionInFlight.current || d.mutationEnCours || d.reviewRequired) return;
    const champs = {};
    if (!typeDerive) champs.numeroCompte = "Numéro requis : 4 à 10 chiffres, commençant par 1 à 8.";
    if (!selected.libelleCompte.trim() || selected.libelleCompte.trim().length > 255)
      champs.libelleCompte = "Libellé requis (255 caractères maximum).";
    if (Object.keys(champs).length) {
      setFieldErrors(champs);
      focusValidation.current = true;
      return;
    }
    actionInFlight.current = true;
    setBusy(true);
    setError("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      const saisie = { ...selected,
        numeroCompte: numeroVerrouille ? original.numeroCompte : selected.numeroCompte,
        libelleCompte: libelleVerrouille ? original.libelleCompte : selected.libelleCompte.trim() };
      if (selected.id) await d.modifierCompte(saisie);
      else await d.creerCompte(saisie);
      setConflict(false);
      setPendingClose(true);
    } catch (e) {
      const result = lireErreurFormulaire(e);
      setError(result.message);
      setConflict(traduireErreur(e).statut === 409 ||
        (Boolean(selected.id) && traduireErreur(e).statut === 404));
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="page accounts-page">
      <PageHeader
        titre="Plan comptable"
        description={
          "Référentiel inspiré du CGNC · " +
          rows.length +
          " / " +
          d.comptes.length +
          " comptes"
        }
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setError("");
              setFieldErrors({});
              setConfirm(false);
              setConflict(false);
              setPendingClose(false);
              setSelected({
                numeroCompte: "",
                libelleCompte: "",
              });
            }}
          >
            <Plus size={16} />
            Nouveau compte
          </Button>
        }
      />
      <div className="filters">
        <input
          className="input"
          aria-label="Rechercher un compte"
          placeholder="Numéro ou libellé…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="chips">
          {["Tous", ...typesCompte].map((t) => (
            <button
              aria-pressed={t === type}
              key={t}
              onClick={() => setType(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th>
                <button
                  className="text-btn"
                  onClick={() => setSort("numeroCompte")}
                >
                  N° Compte ↕
                </button>
              </th>
              <th>
                <button
                  className="text-btn"
                  onClick={() => setSort("libelleCompte")}
                >
                  Libellé du compte ↕
                </button>
              </th>
              <th>Type</th>
              <th>Utilisation</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="mono">{c.numeroCompte}</td>
                <td>{c.libelleCompte}</td>
                <td>
                  <span className={"badge account-type type-" + c.numeroCompte[0]}>
                    {c.typeCompte}
                  </span>
                </td>
                <td className="muted">
                  {protections.get(c.id).lignes > 0 ? (
                    <span className="inline-flex items-center gap-2">
                      <Lock size={13} />
                      {protections.get(c.id).lignes} ligne{protections.get(c.id).lignes > 1 ? "s" : ""}
                    </span>
                  ) : (
                    protections.get(c.id).racineTva ? "TVA protégée" : "Libre"
                  )}
                </td>
                <td>
                  <button
                    className="icon-btn"
                    aria-label={"Grand livre " + c.numeroCompte}
                    onClick={() => nav("/grand-livre?compte=" + c.id)}
                  >
                    <BookText size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={"Détail " + c.numeroCompte}
                    onClick={() => {
                      setSelected({ ...c });
                      setError("");
                      setFieldErrors({});
                      setConfirm(false);
                      setConflict(false);
                      setPendingClose(false);
                    }}
                  >
                    <ChevronRight size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty">
            Aucun compte ne correspond à ces critères.
          </div>
        )}
      </div>
      {selected && (
        <Dialog
          className="account-drawer"
          titre={
            selected.id
              ? "Détail du compte"
              : "Nouveau compte"
          }
          fermer={() => {
            if (busy) return;
            setSelected(null);
            setPendingClose(false);
          }}
        >
          <form ref={formRef} className="auth-form" onSubmit={save}>
            <label className="label">
              Numéro de compte
              <input
                className="input"
                aria-label="Numéro de compte"
                value={selected.numeroCompte}
                disabled={numeroVerrouille || busy}
                aria-invalid={Boolean(fieldErrors.numeroCompte)}
                aria-describedby={
                  fieldErrors.numeroCompte ? "account-number-error" : undefined
                }
                onChange={(e) => {
                  setSelected({ ...selected, numeroCompte: e.target.value });
                  setConfirm(false);
                  setFieldErrors((errors) => ({
                    ...errors,
                    numeroCompte: undefined,
                  }));
                }}
              />
              {fieldErrors.numeroCompte && (
                <small id="account-number-error" className="field-error">
                  {fieldErrors.numeroCompte}
                </small>
              )}
            </label>
            <label className="label">
              Libellé du compte
              <input
                className="input"
                aria-label="Libellé du compte"
                value={selected.libelleCompte}
                disabled={libelleVerrouille || busy}
                aria-invalid={Boolean(fieldErrors.libelleCompte)}
                aria-describedby={
                  fieldErrors.libelleCompte ? "account-label-error" : undefined
                }
                onChange={(e) => {
                  setSelected({ ...selected, libelleCompte: e.target.value });
                  setConfirm(false);
                  setFieldErrors((errors) => ({
                    ...errors,
                    libelleCompte: undefined,
                  }));
                }}
              />
              {fieldErrors.libelleCompte && (
                <small id="account-label-error" className="field-error">
                  {fieldErrors.libelleCompte}
                </small>
              )}
            </label>
            <label className="label">
              Type calculé
              <span className="input" aria-label="Type calculé">
                {typeDerive ?? "Saisissez un numéro valide"}
              </span>
            </label>
            {selected.id && (numeroVerrouille || libelleVerrouille || !original) && (
              <p className="muted">
                {!original ? "Ce compte n’est plus présent dans le registre. Actualisez les données." :
                  protection.valide ? "Compte lié à une écriture validée : numéro, libellé et suppression verrouillés." :
                    protection.racineTva ? "Compte TVA protégé : numéro et suppression verrouillés. Le libellé reste modifiable tant qu’aucune écriture validée ne l’utilise." :
                      "Compte utilisé dans un brouillon : numéro et suppression verrouillés. Le libellé reste modifiable."}
              </p>
            )}
            {error && (
              <p className="error" role="alert" tabIndex={-1}>
                {error}
              </p>
            )}
            {original && ((numeroVerrouille && selected.numeroCompte !== original.numeroCompte) ||
              (libelleVerrouille && selected.libelleCompte !== original.libelleCompte)) && (
              <p className="error" role="alert" tabIndex={-1}>
                La protection a changé. Votre saisie est conservée. Valeurs enregistrées :
                {" "}{original.numeroCompte} — {original.libelleCompte}.{" "}
                <button type="button" className="text-btn" onClick={() => {
                  setSelected((current) => ({ ...current,
                    numeroCompte: numeroVerrouille ? original.numeroCompte : current.numeroCompte,
                    libelleCompte: libelleVerrouille ? original.libelleCompte : current.libelleCompte }));
                  setConfirm(false);
                }}>Reprendre les valeurs protégées</button>
              </p>
            )}
            {pendingClose && (
              <p className="muted" role="status">
                Opération enregistrée. Vérifiez le registre avant de continuer.
              </p>
            )}
            {conflict && (
              <Button type="button" disabled={busy || d.actualisation}
                onClick={() => void d.rafraichir()
                  .then(() => { setConflict(false); setConfirm(false); })
                  .catch((e) => setError(traduireErreur(e).message))}>
                Actualiser le registre sans effacer la saisie
              </Button>
            )}
            {d.reviewRequired && d.fraicheur === "fresh" && (
              <Button type="button" onClick={d.confirmerRevue}>
                J’ai examiné le registre et ma saisie
              </Button>
            )}
            <div className="actions">
              {peutEnregistrer && (
                <Button type="submit" variant="primary" disabled={busy || d.mutationEnCours || d.reviewRequired}>
                  Enregistrer
                </Button>
              )}
              {selected.id && peutSupprimer && (
                <Button
                  type="button"
                  disabled={busy || d.mutationEnCours || d.reviewRequired}
                  onClick={async () => {
                    if (actionInFlight.current || d.mutationEnCours) return;
                    if (!confirm) {
                      setConfirm(true);
                      return;
                    }
                    actionInFlight.current = true;
                    setBusy(true);
                    setError("");
                    try {
                      await d.supprimerCompte(selected.id);
                      setConflict(false);
                      setPendingClose(true);
                    } catch (e) {
                      setError(traduireErreur(e).message);
                      setConflict([404, 409].includes(traduireErreur(e).statut));
                    } finally {
                      actionInFlight.current = false;
                      setBusy(false);
                    }
                  }}
                >
                  {confirm ? "Confirmer la suppression" : "Supprimer"}
                </Button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
