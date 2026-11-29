import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookText, Lock, Plus, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { useData } from "@/context/DataContext";
import { accountingService } from "@/services";
import { traduireErreur } from "@/services/errors";
const types = [
  "Actif",
  "Passif",
  "Trésorerie",
  "Charges",
  "Produits",
  "Capitaux",
];
export default function Comptes() {
  const d = useData(),
    nav = useNavigate(),
    [q, setQ] = useState(""),
    [type, setType] = useState("Tous"),
    [sort, setSort] = useState("numeroCompte"),
    [selected, setSelected] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    usage = (id) =>
      d.ecritures.flatMap((e) => e.lignes).filter((l) => l.compteId === id)
        .length,
    rows = d.comptes
      .filter(
        (c) =>
          (type === "Tous" || c.typeCompte === type) &&
          (c.numeroCompte + " " + c.libelleCompte)
            .toLowerCase()
            .includes(q.toLowerCase()),
      )
      .sort((a, b) => a[sort].localeCompare(b[sort], "fr"));
  const save = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await accountingService.enregistrerCompte(
        selected,
        d.comptes.some((c) => c.id === selected.id),
      );
      await d.rafraichir();
      setSelected(null);
    } catch (e) {
      setError(traduireErreur(e).message);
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
              setConfirm(false);
              setSelected({
                id: crypto.randomUUID(),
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
          <form className="auth-form" onSubmit={save}>
            <label className="label">
              Numéro de compte
              <input
                className="input"
                value={selected.numeroCompte}
                disabled={usage(selected.id) > 0}
                onChange={(e) =>
                  setSelected({ ...selected, numeroCompte: e.target.value })
                }
              />
            </label>
            <label className="label">
              Libellé du compte
              <input
                className="input"
                value={selected.libelleCompte}
                onChange={(e) =>
                  setSelected({ ...selected, libelleCompte: e.target.value })
                }
              />
            </label>
            <label className="label">
              Type
              <select
                aria-label="Type de compte"
                className="select"
                value={selected.typeCompte}
                onChange={(e) =>
                  setSelected({
                    ...selected,
                    typeCompte: e.target.value,
                  })
                }
              >
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {usage(selected.id) > 0 && (
              <p className="muted">
                Ce compte est utilisé dans {usage(selected.id)} lignes. Sa
                suppression est verrouillée.
              </p>
            )}
            {error && (
              <p className="error" role="alert">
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
