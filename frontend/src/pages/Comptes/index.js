import { useEffect, useRef, useState } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import { BookText, Lock, Plus, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
import { typePourNumero, typesCompte, utilisationCompte } from "@/domain/selectors";
import { currentSessionGeneration } from "@/services/api/httpClient";
import { normaliserRecherche } from "@/utils/search";
export default function Comptes() {
  const formRef = useRef(null);
  const discardRef = useRef(null);
  const initialValues = useRef(null);
  const focusValidation = useRef(false);
  const actionInFlight = useRef(false);
  const pendingClosure = useRef(false);
  const mounted = useRef(true);
  const generation = useRef(currentSessionGeneration()).current;
  const active = () => mounted.current && generation === currentSessionGeneration();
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
    [discardRequested, setDiscardRequested] = useState(false),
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
    peutSupprimer = Boolean(original && !pendingClose && !conflict && !protection.suppressionVerrouillee),
    search = normaliserRecherche(q),
    rows = d.comptes
      .filter(
        (c) =>
          (type === "Tous" || c.typeCompte === type) &&
          normaliserRecherche(c.numeroCompte + " " + c.libelleCompte).includes(search),
      )
      .sort((a, b) => a[sort].localeCompare(b[sort], "fr"));
  const actionsLocked = busy || pendingClose || d.mutationEnCours || d.actualisation ||
    d.fraicheur !== "fresh" || d.reviewRequired;
  const unsaved = Boolean(selected && !pendingClose && !pendingClosure.current && initialValues.current &&
    (selected.numeroCompte !== initialValues.current.numeroCompte ||
      selected.libelleCompte !== initialValues.current.libelleCompte));
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    active() && Boolean(selected) && (actionInFlight.current || unsaved) &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  const showDiscard = !pendingClosure.current && !pendingClose &&
    (discardRequested || (blocker.state === "blocked" && !actionInFlight.current));
  const closeForm = () => {
    setSelected(null);
    initialValues.current = null;
    pendingClosure.current = false;
    setPendingClose(false);
    setDiscardRequested(false);
  };
  const keepEditing = () => {
    setDiscardRequested(false);
    if (blocker.state === "blocked") blocker.reset();
    formRef.current?.querySelector('input:not(:disabled), button:not(:disabled)')?.focus();
  };
  const discardChanges = () => {
    if (blocker.state === "blocked") blocker.proceed();
    else closeForm();
  };
  const requestClose = () => {
    if (actionInFlight.current) return;
    if (showDiscard) { keepEditing(); return; }
    if (unsaved) { setDiscardRequested(true); return; }
    closeForm();
  };
  const confirmationCurrent = confirm && confirm.account === original && confirm.entries === d.ecritures &&
    confirm.numeroCompte === selected?.numeroCompte && confirm.libelleCompte === selected?.libelleCompte && peutSupprimer;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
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
    if (showDiscard) discardRef.current?.focus();
  }, [showDiscard]);
  useEffect(() => {
    if (blocker.state === "blocked" && (!selected || pendingClosure.current || actionInFlight.current))
      blocker.reset();
  }, [blocker, selected, pendingClose, busy]);
  useEffect(() => {
    if (!active() || (!unsaved && !actionInFlight.current)) return;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [unsaved, busy]);
  useEffect(() => {
    setConfirm(false);
  }, [original, d.ecritures, selected?.numeroCompte, selected?.libelleCompte,
    protection?.numeroVerrouille, protection?.libelleVerrouille, protection?.suppressionVerrouillee,
    d.fraicheur, d.reviewRequired]);
  useEffect(() => {
    if (pendingClose && !busy && !d.mutationEnCours && d.fraicheur === "fresh" && !d.reviewRequired) {
      closeForm();
    }
  }, [pendingClose, busy, d.mutationEnCours, d.fraicheur, d.reviewRequired]);
  const save = async (e) => {
    e.preventDefault();
    if (!active() || !peutEnregistrer || actionInFlight.current || pendingClosure.current || actionsLocked) return;
    const champs = {};
    if (!typeDerive) champs.numeroCompte = "Numéro requis : 4 à 10 chiffres, commençant par 1 à 8.";
    if (!selected.libelleCompte.trim() || [...selected.libelleCompte.trim()].length > 255)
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
    setDiscardRequested(false);
    focusValidation.current = false;
    try {
      const saisie = { ...selected,
        numeroCompte: numeroVerrouille ? original.numeroCompte : selected.numeroCompte,
        libelleCompte: libelleVerrouille ? original.libelleCompte : selected.libelleCompte.trim() };
      if (selected.id) await d.modifierCompte(saisie);
      else await d.creerCompte(saisie);
      if (!active()) return;
      setConflict(false);
      pendingClosure.current = true;
      setPendingClose(true);
    } catch (e) {
      if (!active()) return;
      const result = lireErreurFormulaire(e);
      setError(result.message);
      setConflict(traduireErreur(e).statut === 409 ||
        (Boolean(selected.id) && traduireErreur(e).statut === 404));
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      actionInFlight.current = false;
      if (active()) setBusy(false);
    }
  };
  return (
    <div className="page accounts-page">
      <PageHeader
        titre="Plan comptable"
        description={`${rows.length} compte${rows.length === 1 ? "" : "s"}${type !== "Tous" || search ? ` affiché${rows.length === 1 ? "" : "s"} sur ${d.comptes.length}` : ""}`}
        actions={
          <Button
            variant="primary"
            disabled={actionsLocked}
            onClick={() => {
              if (!active() || actionInFlight.current || pendingClosure.current || actionsLocked) return;
              setError("");
              setFieldErrors({});
              setConfirm(false);
              setConflict(false);
              pendingClosure.current = false;
              setPendingClose(false);
              initialValues.current = { numeroCompte: "", libelleCompte: "" };
              setDiscardRequested(false);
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
          placeholder="Rechercher par numéro ou libellé…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="chips" role="group" aria-label="Filtrer par catégorie comptable">
          {["Tous", ...typesCompte].map((t) => (
            <button
              aria-pressed={t === type}
              key={t}
              onClick={() => setType(t)}
            >
              {t === "Tous" ? "Toutes les catégories" : t}
            </button>
          ))}
        </div>
      </div>
      <div className="glass table-wrap">
        <table>
          <thead>
            <tr>
              <th aria-sort={sort === "numeroCompte" ? "ascending" : undefined}>
                <button
                  className="text-btn"
                  onClick={() => setSort("numeroCompte")}
                >
                  N° de compte {sort === "numeroCompte" && <span aria-hidden="true">↑</span>}
                </button>
              </th>
              <th aria-sort={sort === "libelleCompte" ? "ascending" : undefined}>
                <button
                  className="text-btn"
                  onClick={() => setSort("libelleCompte")}
                >
                  Libellé du compte {sort === "libelleCompte" && <span aria-hidden="true">↑</span>}
                </button>
              </th>
              <th>Catégorie comptable</th>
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
                  {protections.get(c.id).racineTva && (
                    <span className="block">Compte TVA protégé</span>
                  )}
                  {protections.get(c.id).lignes > 0 ? (
                    <span className="inline-flex items-center gap-2">
                      <Lock size={13} />
                      {protections.get(c.id).valide ? "Écritures validées" : "Utilisé uniquement dans des brouillons"}
                      {" · "}{protections.get(c.id).lignes} ligne{protections.get(c.id).lignes > 1 ? "s" : ""}
                    </span>
                  ) : (
                    "Non utilisé"
                  )}
                </td>
                <td>
                  <button
                    className="icon-btn"
                    aria-label={"Grand livre " + c.numeroCompte}
                    disabled={busy || pendingClose || d.mutationEnCours}
                    onClick={() => {
                      if (!actionInFlight.current && !pendingClosure.current && !d.mutationEnCours)
                        nav("/grand-livre?compte=" + c.id);
                    }}
                  >
                    <BookText size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={"Détail " + c.numeroCompte}
                    disabled={actionsLocked}
                    onClick={() => {
                      if (!active() || actionInFlight.current || pendingClosure.current || actionsLocked) return;
                      initialValues.current = { numeroCompte: c.numeroCompte, libelleCompte: c.libelleCompte };
                      setDiscardRequested(false);
                      setSelected({ ...c });
                      setError("");
                      setFieldErrors({});
                      setConfirm(false);
                      setConflict(false);
                      pendingClosure.current = false;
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
          suspendu={d.fraicheur !== "fresh" && !showDiscard}
          fermetureBloquee={busy}
          titre={
            selected.id
              ? "Détail du compte"
              : "Nouveau compte"
          }
          fermer={requestClose}
        >
          <form ref={formRef} className="auth-form" onSubmit={save}>
            <label className="label">
              Numéro de compte
              <input
                className="input"
                aria-label="Numéro de compte"
                inputMode="numeric"
                value={selected.numeroCompte}
                disabled={numeroVerrouille || actionsLocked}
                aria-invalid={Boolean(fieldErrors.numeroCompte)}
                aria-describedby={
                  fieldErrors.numeroCompte ? "account-number-error" : undefined
                }
                onChange={(e) => {
                  if (actionInFlight.current || pendingClosure.current || actionsLocked) return;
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
                disabled={libelleVerrouille || actionsLocked}
                aria-invalid={Boolean(fieldErrors.libelleCompte)}
                aria-describedby={
                  fieldErrors.libelleCompte ? "account-label-help account-label-error" : "account-label-help"
                }
                onChange={(e) => {
                  if (actionInFlight.current || pendingClosure.current || actionsLocked) return;
                  setSelected({ ...selected, libelleCompte: e.target.value });
                  setConfirm(false);
                  setFieldErrors((errors) => ({
                    ...errors,
                    libelleCompte: undefined,
                  }));
                }}
              />
              <small id="account-label-help" className="muted">255 caractères maximum.</small>
              {fieldErrors.libelleCompte && (
                <small id="account-label-error" className="field-error">
                  {fieldErrors.libelleCompte}
                </small>
              )}
            </label>
            <label className="label">
              Catégorie comptable
              <output className="input" aria-label="Catégorie comptable">
                {typeDerive ?? "Saisissez un numéro valide"}
              </output>
            </label>
            {selected.id && (numeroVerrouille || libelleVerrouille || !original) && (
              <p className="muted">
                {!original ? "Ce compte n’est plus disponible. Actualisez vos données." :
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
                Les conditions de modification de ce compte ont changé. Votre saisie est conservée. Valeurs enregistrées :
                {" "}{original.numeroCompte} — {original.libelleCompte}.{" "}
                <button type="button" className="text-btn" disabled={actionsLocked} onClick={() => {
                  if (actionInFlight.current || pendingClosure.current || actionsLocked) return;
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
            {showDiscard && (
              <div role="alert" tabIndex={-1} ref={discardRef}>
                <p>Des modifications non enregistrées seront perdues.</p>
                <div className="actions">
                  <Button type="button" onClick={keepEditing}>Continuer la modification</Button>
                  <Button type="button" onClick={discardChanges}>Abandonner les modifications</Button>
                </div>
              </div>
            )}
            {conflict && (
              <Button type="button" disabled={busy || d.actualisation}
                onClick={() => void d.rafraichir()
                  .then(() => { if (active()) { setConflict(false); setConfirm(false); } })
                  .catch((e) => { if (active()) setError(traduireErreur(e).message); })}>
                Actualiser les données et conserver ma saisie
              </Button>
            )}
            {d.reviewRequired && d.fraicheur === "fresh" && (
              <Button type="button" onClick={d.confirmerRevue}>
                J’ai vérifié les données actualisées et ma saisie
              </Button>
            )}
            <div className="actions">
              {peutEnregistrer && (
                <Button type="submit" variant="primary" disabled={actionsLocked}>
                  Enregistrer
                </Button>
              )}
              {selected.id && peutSupprimer && (
                <Button
                  type="button"
                  disabled={actionsLocked}
                  onClick={async () => {
                    if (!active() || actionInFlight.current || pendingClosure.current || actionsLocked || !peutSupprimer) return;
                    if (!confirmationCurrent) {
                      setConfirm({ account: original, entries: d.ecritures,
                        numeroCompte: selected.numeroCompte, libelleCompte: selected.libelleCompte });
                      return;
                    }
                    actionInFlight.current = true;
                    setBusy(true);
                    setError("");
                    setDiscardRequested(false);
                    try {
                      await d.supprimerCompte(selected.id);
                      if (!active()) return;
                      setConflict(false);
                      pendingClosure.current = true;
                      setPendingClose(true);
                    } catch (e) {
                      if (!active()) return;
                      setConfirm(false);
                      setError(traduireErreur(e).message);
                      setConflict([404, 409].includes(traduireErreur(e).statut));
                    } finally {
                      actionInFlight.current = false;
                      if (active()) setBusy(false);
                    }
                  }}
                >
                  {confirmationCurrent ? "Confirmer la suppression" : "Supprimer"}
                </Button>
              )}
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
