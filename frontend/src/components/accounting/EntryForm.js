import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Sparkles, Check } from "lucide-react";
import { AccountCombobox } from "@/components/accounting/AccountCombobox";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { DateInput } from "@/components/ui/DateInput";
import { Button } from "@/components/ui/Button";
import { BalanceRing } from "@/components/motion/BalanceRing";
import { FlowBeams } from "@/components/motion/FlowBeams";
import { ParticleBurst } from "@/components/motion/ParticleBurst";
import { useData } from "@/context/DataContext";
import { useAuth } from "@/context/AuthContext";
import { usePeriod } from "@/context/PeriodContext";
import { validerEcriture } from "@/domain/entryValidation";
import { preparerFlux, totaliserSaisie } from "@/domain/flow";
import { etatEquilibre } from "@/domain/selectors";
import {
  centimesToDhInput,
  parseMoneyInput,
  formatMoney,
  formatAmount,
} from "@/utils/money";
import { traduireErreur } from "@/services/errors";
import { configuration } from "@/services";
import { useReducedMotion } from "@/hooks/useReducedMotion";
const empty = () => ({
  id: crypto.randomUUID(),
  compteId: "",
  debit: "",
  credit: "",
});
export function EntryForm({ existing }) {
  const d = useData(),
    { utilisateur } = useAuth(),
    { periode } = usePeriod(),
    nav = useNavigate(),
    reduced = useReducedMotion(),
    initialJournal =
      d.journaux.find((j) => j.codeJournal === "VE") ?? d.journaux[0];
  const suggest = (jid, date) => {
    const code = d.journaux.find((j) => j.id === jid)?.codeJournal ?? "",
      prefix = code + "-" + date.slice(0, 4) + "-";
    let n = 1;
    while (
      d.ecritures.some(
        (e) => e.reference === prefix + String(n).padStart(3, "0"),
      )
    )
      n++;
    return prefix + String(n).padStart(3, "0");
  };
  const [date, setDate] = useState(
      existing?.dateEcriture ??
        (configuration.dateInitiale.startsWith(periode)
          ? configuration.dateInitiale
          : periode + "-15"),
    ),
    [journal, setJournal] = useState(
      existing?.journalId ?? initialJournal?.id ?? "",
    ),
    [ref, setRef] = useState(
      existing?.reference ??
        suggest(
          initialJournal?.id ?? "",
          configuration.dateInitiale.startsWith(periode)
            ? configuration.dateInitiale
            : periode + "-15",
        ),
    ),
    [auto, setAuto] = useState(!existing),
    [label, setLabel] = useState(existing?.libelleEcriture ?? ""),
    [lines, setLines] = useState(() =>
      existing
        ? existing.lignes.map((l) => ({
            id: l.id,
            compteId: l.compteId,
            debit: l.debitCentimes ? centimesToDhInput(l.debitCentimes) : "",
            credit: l.creditCentimes ? centimesToDhInput(l.creditCentimes) : "",
          }))
        : [empty(), empty()],
    ),
    [errors, setErrors] = useState([]),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved) {
      const t = setTimeout(() => nav("/ecritures"), reduced ? 100 : 1700);
      return () => clearTimeout(t);
    }
  }, [saved, nav, reduced]);
  const parsed = lines.map((l, i) => ({
      id: l.id,
      compteId: l.compteId,
      debitCentimes: parseMoneyInput(l.debit) ?? NaN,
      creditCentimes: parseMoneyInput(l.credit) ?? NaN,
      ordre: i + 1,
    })),
    totals = totaliserSaisie(parsed),
    total = { d: totals.debitCentimes, c: totals.creditCentimes },
    etat = etatEquilibre(total.d, total.c),
    invalid = totals.invalide;
  const change = (i, k, v) =>
    setLines((ls) =>
      ls.map((l, n) =>
        n === i
          ? {
              ...l,
              [k]: v,
              ...(k === "debit" && v
                ? { credit: "" }
                : k === "credit" && v
                  ? { debit: "" }
                  : {}),
            }
          : l,
      ),
    );
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const entry = {
        id: existing?.id ?? crypto.randomUUID(),
        dateEcriture: date,
        reference: ref.trim(),
        libelleEcriture: label.trim(),
        journalId: journal,
        utilisateurId: utilisateur.id,
        lignes: parsed,
      },
      errs = validerEcriture(entry, d.ecritures, d.comptes, d.journaux);
    setErrors(errs.map((e) => e.message));
    if (errs.length) return;
    setBusy(true);
    try {
      await d.enregistrer(entry);
      setSaved(true);
    } catch (e) {
      setErrors([traduireErreur(e).message]);
      setBusy(false);
    }
  };
  const example = () => {
    const bank = d.comptes.find((c) => c.numeroCompte === "5141"),
      client = d.comptes.find((c) => c.numeroCompte === "3421"),
      jq = d.journaux.find((j) => j.codeJournal === "BQ"),
      value = d.ecritures
        .flatMap((e) => e.lignes)
        .find(
          (l) => l.compteId === client?.id && l.debitCentimes > 0,
        )?.debitCentimes;
    if (!bank || !client || !jq || !value) return;
    setJournal(jq.id);
    setRef(suggest(jq.id, date));
    setLabel("Encaissement client — virement");
    setLines([
      { ...empty(), compteId: bank.id, debit: centimesToDhInput(value) },
      { ...empty(), compteId: client.id, credit: centimesToDhInput(value) },
    ]);
    setErrors([]);
  };
  return (
    <form className="page" onSubmit={submit} noValidate>
      <PageHeader
        titre={existing ? "Modifier l’écriture" : "Nouvelle écriture"}
        description="Chaque ligne porte soit un débit, soit un crédit. L’anneau se referme quand l’écriture est équilibrée."
        actions={
          <Button type="button" onClick={example}>
            <Sparkles size={16} />
            Remplir un exemple
          </Button>
        }
      />
      <div className="form-grid">
        <div className="form-main">
          <div className="glass card">
            <div className="entry-fields">
              <label className="label">
                Journal
                <select
                  className="select"
                  value={journal}
                  onChange={(e) => {
                    setJournal(e.target.value);
                    if (auto) setRef(suggest(e.target.value, date));
                  }}
                >
                  {d.journaux.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.codeJournal} — {j.libelleJournal}
                    </option>
                  ))}
                </select>
              </label>
              <label className="label">
                Date
                <DateInput
                  value={date}
                  onChange={(value) => {
                    setDate(value);
                    if (auto) setRef(suggest(journal, value));
                  }}
                />
              </label>
              <label className="label">
                Référence
                <input
                  className="input"
                  value={ref}
                  onChange={(e) => {
                    setRef(e.target.value);
                    setAuto(false);
                  }}
                />
              </label>
            </div>
            <label className="label" style={{ marginTop: 14 }}>
              Libellé
              <input
                className="input"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex. Facture client F-2026-119"
              />
            </label>
          </div>
          <div className="glass card">
            <header className="row-between entry-lines-header">
              <h2>Lignes</h2>
              <span className="muted">Montants en DH · format 1 200,00</span>
            </header>
            <div className="entry-lines">
              {lines.map((l, i) => (
                <div className="entry-line" key={l.id}>
                  <span className="line-number mono muted">{i + 1}</span>
                  <AccountCombobox
                    comptes={d.comptes}
                    value={l.compteId}
                    onChange={(v) => change(i, "compteId", v)}
                    label={"Compte ligne " + (i + 1)}
                  />
                  {["debit", "credit"].map((k) => (
                    <input
                      key={k}
                      className={"input mono amount-input " + k}
                      inputMode="decimal"
                      aria-label={
                        (k === "debit" ? "Débit" : "Crédit") +
                        " ligne " +
                        (i + 1)
                      }
                      aria-invalid={parseMoneyInput(l[k]) === null}
                      value={l[k]}
                      onChange={(e) => change(i, k, e.target.value)}
                      placeholder={k === "debit" ? "Débit" : "Crédit"}
                    />
                  ))}
                  <button
                    className="icon-btn"
                    type="button"
                    disabled={lines.length <= 2}
                    aria-label={"Supprimer ligne " + (i + 1)}
                    onClick={() =>
                      setLines((ls) => ls.filter((x) => x.id !== l.id))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
            <footer className="entry-lines-footer row-between">
              <Button
                type="button"
                onClick={() => setLines((ls) => [...ls, empty()])}
              >
                <Plus size={15} />
                Ajouter une ligne
              </Button>
              <div className="mono">
                <span>
                  <span className="muted">Débit </span>
                  {formatAmount(total.d)}
                </span>
                <span>
                  <span className="muted">Crédit </span>
                  {formatAmount(total.c)}
                </span>
              </div>
            </footer>
          </div>
          {errors.length > 0 && (
            <div role="alert" className="error">
              {errors.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </div>
          )}
          <div className="actions entry-save">
            <Button
              type="button"
              disabled={busy}
              onClick={() => nav("/ecritures")}
            >
              Annuler
            </Button>
            <MagneticButton
              type="submit"
              variant="primary"
              aria-label="Enregistrer l’écriture"
              disabled={busy}
            >
              <Check size={16} />
              {busy ? "Enregistrement…" : "Enregistrer"}
            </MagneticButton>
          </div>
        </div>
        <aside className="glass card balance-summary">
          <header className="row-between">
            <h2>Équilibre</h2>
            <span className="muted">Débit = Crédit</span>
          </header>
          <BalanceRing etat={etat} large />
          {invalid && (
            <p className="rose" aria-live="polite">
              Un montant est invalide.
            </p>
          )}
          <div className="tax-pair">
            <div>
              <span className="muted">Débit</span>
              <p className="mono">{formatMoney(total.d)}</p>
            </div>
            <div>
              <span className="muted">Crédit</span>
              <p className="mono">{formatMoney(total.c)}</p>
            </div>
          </div>
        </aside>
      </div>
      {saved && (
        <>
          <FlowBeams reference={ref} flux={preparerFlux(parsed, d.comptes)} />
          <ParticleBurst />
        </>
      )}
    </form>
  );
}
