import { useEffect, useRef, useState } from "react";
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
import { lireErreurFormulaire } from "@/services/errors";
import { configuration } from "@/services";
import { useReducedMotion } from "@/hooks/useReducedMotion";
const empty = () => ({
  id: crypto.randomUUID(),
  compteId: "",
  debit: "",
  credit: "",
});
export function EntryForm({ existing }) {
  const formRef = useRef(null);
  const focusValidation = useRef(false);
  const d = useData();
  const { periode, setPeriode } = usePeriod();
  const nav = useNavigate();
  const reduced = useReducedMotion();
  const initialJournal =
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
  const initialDate = configuration.dateInitiale.startsWith(periode)
    ? configuration.dateInitiale
    : periode + "-15";
  const [date, setDate] = useState(existing?.dateEcriture ?? initialDate);
  const [journal, setJournal] = useState(
    existing?.journalId ?? initialJournal?.id ?? "",
  );
  const [reference, setReference] = useState(
    existing?.reference ?? suggest(initialJournal?.id ?? "", initialDate),
  );
  const [auto, setAuto] = useState(!existing);
  const [label, setLabel] = useState(existing?.libelleEcriture ?? "");
  const [lignesSaisie, setLignesSaisie] = useState(() =>
    existing
      ? existing.lignes.map((l) => ({
          id: l.id,
          compteId: l.compteId,
          debit: l.debitCentimes ? centimesToDhInput(l.debitCentimes) : "",
          credit: l.creditCentimes ? centimesToDhInput(l.creditCentimes) : "",
        }))
      : [empty(), empty()],
  );
  const [errors, setErrors] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved) {
      const t = setTimeout(() => nav("/ecritures"), reduced ? 100 : 1700);
      return () => clearTimeout(t);
    }
  }, [saved, nav, reduced]);
  useEffect(() => {
    if (focusValidation.current) {
      const target =
        formRef.current?.querySelector('[aria-invalid="true"]') ??
        formRef.current?.querySelector('[role="alert"]');
      target?.focus();
      focusValidation.current = false;
    }
  }, [fieldErrors, errors]);
  const lignesCalculees = lignesSaisie.map((l, i) => ({
    id: l.id,
    compteId: l.compteId,
    debitCentimes: parseMoneyInput(l.debit) ?? NaN,
    creditCentimes: parseMoneyInput(l.credit) ?? NaN,
    ordre: i + 1,
  }));
  const totauxSaisie = totaliserSaisie(lignesCalculees);
  const etatBalance = etatEquilibre(
    totauxSaisie.debitCentimes,
    totauxSaisie.creditCentimes,
  );
  const montantsInvalides = totauxSaisie.invalide;
  const change = (i, k, v) => {
    setLignesSaisie((ls) =>
      ls.map((line, index) => {
        if (index !== i) return line;
        const updated = { ...line, [k]: v };
        if (k === "debit" && v) updated.credit = "";
        if (k === "credit" && v) updated.debit = "";
        return updated;
      }),
    );
    setFieldErrors((errors) => ({
      ...errors,
      [`lignes.${i}.${k}`]: undefined,
      [`lignes.${i}`]: undefined,
    }));
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const entry = {
        ...(existing ? { id: existing.id } : {}),
        dateEcriture: date,
        reference: reference.trim(),
        libelleEcriture: label.trim(),
        journalId: journal,
        lignes: lignesCalculees,
      },
      errs = validerEcriture(entry, d.ecritures, d.comptes, d.journaux);
    setErrors(errs.map((e) => e.message));
    setFieldErrors(Object.fromEntries(errs.map((e) => [e.champ, e.message])));
    focusValidation.current = true;
    if (errs.length) return;
    setBusy(true);
    try {
      await d.enregistrer(entry);
      setPeriode(entry.dateEcriture.slice(0, 7));
      setSaved(true);
    } catch (e) {
      const result = lireErreurFormulaire(e, {
        debitCentimes: "debit",
        creditCentimes: "credit",
      });
      setErrors([result.message]);
      focusValidation.current = true;
      setFieldErrors(result.champs);
      setBusy(false);
    }
  };
  const example = () => {
    const hasDraft = Boolean(
      existing ||
      (!auto && reference.trim()) ||
      label.trim() ||
      lignesSaisie.some((line) => line.compteId || line.debit || line.credit),
    );
    if (
      hasDraft &&
      !window.confirm("Remplacer la saisie actuelle par un exemple ?")
    )
      return;
    const client = d.comptes.find((c) => c.numeroCompte === "3421"),
      sales = d.comptes.find((c) => c.numeroCompte === "7111"),
      vat = d.comptes.find((c) => c.numeroCompte === "4455"),
      salesJournal = d.journaux.find((j) => j.codeJournal === "VE");
    if (!client || !sales || !vat || !salesJournal) return;
    setJournal(salesJournal.id);
    setReference(suggest(salesJournal.id, date));
    setLabel("Vente de marchandises à crédit — TVA 20 %");
    setLignesSaisie([
      { ...empty(), compteId: client.id, debit: centimesToDhInput(120000) },
      { ...empty(), compteId: sales.id, credit: centimesToDhInput(100000) },
      { ...empty(), compteId: vat.id, credit: centimesToDhInput(20000) },
    ]);
    setErrors([]);
    setFieldErrors({});
  };
  return (
    <form ref={formRef} className="page" onSubmit={submit} noValidate>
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
                  aria-label="Journal"
                  value={journal}
                  aria-invalid={Boolean(fieldErrors.journalId)}
                  aria-describedby={
                    fieldErrors.journalId ? "entry-journal-error" : undefined
                  }
                  onChange={(e) => {
                    setJournal(e.target.value);
                    if (auto) setReference(suggest(e.target.value, date));
                    setFieldErrors((errors) => ({
                      ...errors,
                      journalId: undefined,
                    }));
                  }}
                >
                  {d.journaux.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.codeJournal} — {j.libelleJournal}
                    </option>
                  ))}
                </select>
                {fieldErrors.journalId && (
                  <small id="entry-journal-error" className="field-error">
                    {fieldErrors.journalId}
                  </small>
                )}
              </label>
              <label className="label">
                Date
                <DateInput
                  value={date}
                  invalid={Boolean(fieldErrors.dateEcriture)}
                  errorId="entry-date-error"
                  onChange={(value) => {
                    setDate(value);
                    if (auto) setReference(suggest(journal, value));
                    setFieldErrors((errors) => ({
                      ...errors,
                      dateEcriture: undefined,
                    }));
                  }}
                />
                {fieldErrors.dateEcriture && (
                  <small id="entry-date-error" className="field-error">
                    {fieldErrors.dateEcriture}
                  </small>
                )}
              </label>
              <label className="label">
                Référence
                <input
                  className="input"
                  aria-label="Référence"
                  value={reference}
                  aria-invalid={Boolean(fieldErrors.reference)}
                  aria-describedby={
                    fieldErrors.reference ? "entry-reference-error" : undefined
                  }
                  onChange={(e) => {
                    setReference(e.target.value);
                    setAuto(false);
                    setFieldErrors((errors) => ({
                      ...errors,
                      reference: undefined,
                    }));
                  }}
                />
                {fieldErrors.reference && (
                  <small id="entry-reference-error" className="field-error">
                    {fieldErrors.reference}
                  </small>
                )}
              </label>
            </div>
            <label className="label" style={{ marginTop: 14 }}>
              Libellé
              <input
                className="input"
                aria-label="Libellé"
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value);
                  setFieldErrors((errors) => ({
                    ...errors,
                    libelleEcriture: undefined,
                  }));
                }}
                aria-invalid={Boolean(fieldErrors.libelleEcriture)}
                aria-describedby={
                  fieldErrors.libelleEcriture ? "entry-label-error" : undefined
                }
                placeholder="Ex. Facture client F-2026-119"
              />
              {fieldErrors.libelleEcriture && (
                <small id="entry-label-error" className="field-error">
                  {fieldErrors.libelleEcriture}
                </small>
              )}
            </label>
          </div>
          <div className="glass card">
            <header className="row-between entry-lines-header">
              <h2>Lignes</h2>
              <span className="muted">Montants en DH · format 1 200,00</span>
            </header>
            <div className="entry-lines">
              {lignesSaisie.map((l, i) => (
                <div className="entry-line" key={l.id}>
                  <span className="line-number mono muted">{i + 1}</span>
                  <AccountCombobox
                    comptes={d.comptes}
                    value={l.compteId}
                    onChange={(v) => change(i, "compteId", v)}
                    label={"Compte ligne " + (i + 1)}
                    error={fieldErrors[`lignes.${i}.compteId`]}
                    errorId={`entry-line-${i}-account-error`}
                  />
                  {["debit", "credit"].map((k) => (
                    <div className={"entry-amount-field " + k} key={k}>
                      <input
                        className="input mono amount-input"
                        inputMode="decimal"
                        aria-label={
                          (k === "debit" ? "Débit" : "Crédit") +
                          " ligne " +
                          (i + 1)
                        }
                        aria-invalid={
                          parseMoneyInput(l[k]) === null ||
                          Boolean(fieldErrors[`lignes.${i}.${k}`]) ||
                          Boolean(fieldErrors[`lignes.${i}`])
                        }
                        aria-describedby={
                          fieldErrors[`lignes.${i}.${k}`]
                            ? `entry-line-${i}-${k}-error`
                            : fieldErrors[`lignes.${i}`]
                              ? `entry-line-${i}-error`
                              : undefined
                        }
                        value={l[k]}
                        onChange={(e) => change(i, k, e.target.value)}
                        placeholder={k === "debit" ? "Débit" : "Crédit"}
                      />
                      {fieldErrors[`lignes.${i}.${k}`] && (
                        <small
                          id={`entry-line-${i}-${k}-error`}
                          className="field-error"
                        >
                          {fieldErrors[`lignes.${i}.${k}`]}
                        </small>
                      )}
                    </div>
                  ))}
                  <button
                    className="icon-btn"
                    type="button"
                    disabled={lignesSaisie.length <= 2}
                    aria-label={"Supprimer ligne " + (i + 1)}
                    onClick={() => {
                      setLignesSaisie((ls) => ls.filter((x) => x.id !== l.id));
                      setFieldErrors({});
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                  {fieldErrors[`lignes.${i}`] && (
                    <small
                      id={`entry-line-${i}-error`}
                      className="field-error entry-line-error"
                    >
                      {fieldErrors[`lignes.${i}`]}
                    </small>
                  )}
                </div>
              ))}
            </div>
            <footer className="entry-lines-footer row-between">
              <Button
                type="button"
                onClick={() => setLignesSaisie((ls) => [...ls, empty()])}
              >
                <Plus size={15} />
                Ajouter une ligne
              </Button>
              <div className="mono">
                <span>
                  <span className="muted">Débit </span>
                  {formatAmount(totauxSaisie.debitCentimes)}
                </span>
                <span>
                  <span className="muted">Crédit </span>
                  {formatAmount(totauxSaisie.creditCentimes)}
                </span>
              </div>
            </footer>
          </div>
          {errors.length > 0 && (
            <div role="alert" className="error" tabIndex={-1}>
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
          <BalanceRing etat={etatBalance} large />
          {montantsInvalides && (
            <p className="rose" aria-live="polite">
              Un montant est invalide.
            </p>
          )}
          <div className="tax-pair">
            <div>
              <span className="muted">Débit</span>
              <p className="mono">{formatMoney(totauxSaisie.debitCentimes)}</p>
            </div>
            <div>
              <span className="muted">Crédit</span>
              <p className="mono">{formatMoney(totauxSaisie.creditCentimes)}</p>
            </div>
          </div>
        </aside>
      </div>
      {saved && (
        <>
          <FlowBeams
            reference={reference}
            flux={preparerFlux(lignesCalculees, d.comptes)}
          />
          <ParticleBurst />
        </>
      )}
    </form>
  );
}
