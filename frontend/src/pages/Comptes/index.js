import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookText, Lock, Plus, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { accountingService } from "@/services";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
const types = [
  "Actif",
  "Passif",
  "Trésorerie",
  "Charges",
  "Produits",
  "Capitaux",
];
export default function Comptes() {
  const formRef = useRef(null);
  const focusValidation = useRef(false);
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
    usageCounts = new Map(),
    usage = (id) => usageCounts.get(id) ?? 0,
    rows = d.comptes
      .filter(
        (c) =>
          (type === "Tous" || c.typeCompte === type) &&
          (c.numeroCompte + " " + c.libelleCompte)
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort((a, b) => a[sort].localeCompare(b[sort], "fr"));
  for (const ecriture of d.ecritures)
    for (const ligne of ecriture.lignes)
      usageCounts.set(
        ligne.compteId,
        (usageCounts.get(ligne.compteId) ?? 0) + 1,
      );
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
  const save = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      await accountingService.enregistrerCompte(
        selected,
        d.comptes.some((c) => c.id === selected.id),
      );
      await d.rafraichir();
      setSelected(null);
    } catch (e) {
      const result = lireErreurFormulaire(e);
      setError(result.message);
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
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
              setSelected({
                numeroCompte: "",
                libelleCompte: "",
                typeCompte: "Actif",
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
          {["Tous", ...types].map((t) => (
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
                  <span className={"badge account-type type-" + c.typeCompte}>
                    {c.typeCompte}
                  </span>
                </td>
                <td className="muted">
                  {usage(c.id) > 0 ? (
                    <span className="inline-flex items-center gap-2">
                      <Lock size={13} />
                      {usage(c.id)} ligne{usage(c.id) > 1 ? "s" : ""}
                    </span>
                  ) : (
                    "Libre"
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
            d.comptes.some((c) => c.id === selected.id)
              ? "Détail du compte"
              : "Nouveau compte"
          }
          fermer={() => setSelected(null)}
        >
          <form ref={formRef} className="auth-form" onSubmit={save}>
            <label className="label">
              Numéro de compte
              <input
                className="input"
                aria-label="Numéro de compte"
                value={selected.numeroCompte}
                disabled={usage(selected.id) > 0}
                aria-invalid={Boolean(fieldErrors.numeroCompte)}
                aria-describedby={
                  fieldErrors.numeroCompte ? "account-number-error" : undefined
                }
                onChange={(e) => {
                  setSelected({ ...selected, numeroCompte: e.target.value });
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
                aria-invalid={Boolean(fieldErrors.libelleCompte)}
                aria-describedby={
                  fieldErrors.libelleCompte ? "account-label-error" : undefined
                }
                onChange={(e) => {
                  setSelected({ ...selected, libelleCompte: e.target.value });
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
              Type
              <select
                aria-label="Type de compte"
                className="select"
                value={selected.typeCompte}
                aria-invalid={Boolean(fieldErrors.typeCompte)}
                aria-describedby={
                  fieldErrors.typeCompte ? "account-type-error" : undefined
                }
                onChange={(e) => {
                  setSelected({
                    ...selected,
                    typeCompte: e.target.value,
                  });
                  setFieldErrors((errors) => ({
                    ...errors,
                    typeCompte: undefined,
                  }));
                }}
              >
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              {fieldErrors.typeCompte && (
                <small id="account-type-error" className="field-error">
                  {fieldErrors.typeCompte}
                </small>
              )}
            </label>
            {usage(selected.id) > 0 && (
              <p className="muted">
                Ce compte est utilisé dans {usage(selected.id)} lignes. Sa
                suppression est verrouillée.
              </p>
            )}
            {error && (
              <p className="error" role="alert" tabIndex={-1}>
                {error}
              </p>
            )}
            <div className="actions">
              <Button type="submit" variant="primary" disabled={busy}>
                Enregistrer
              </Button>
              {d.comptes.some((c) => c.id === selected.id) && (
                <Button
                  type="button"
                  disabled={busy || usage(selected.id) > 0}
                  onClick={async () => {
                    if (!confirm) {
                      setConfirm(true);
                      return;
                    }
                    setBusy(true);
                    try {
                      await accountingService.supprimerCompte(selected.id);
                      await d.rafraichir();
                      setSelected(null);
                    } catch (e) {
                      setError(traduireErreur(e).message);
                    } finally {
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
