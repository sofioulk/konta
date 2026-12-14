import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate } from "react-router-dom";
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
import { changerMontant, validerEcriture } from "@/domain/entryValidation";
import { preparerFlux, totaliserSaisie } from "@/domain/flow";
import { contrepassationDirecte, etatEquilibre, numeroDefinitif } from "@/domain/selectors";
import {
  centimesToDhInput,
  parseMoneyInput,
  formatMoney,
  formatAmount,
} from "@/utils/money";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { currentSessionGeneration } from "@/services/api/httpClient";
const empty = () => ({
  id: crypto.randomUUID(),
  compteId: "",
  debit: "",
  credit: "",
});
const todayCasablanca = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
export function EntryForm({ existing, currentEntry, mode }) {
  const formRef = useRef(null);
  const focusValidation = useRef(false);
  const lineToFocus = useRef(null);
  const actionInFlight = useRef(false);
  const mounted = useRef(true);
  const generation = useRef(currentSessionGeneration()).current;
  const location = useLocation();
  const latestLocation = useRef(location.key);
  latestLocation.current = location.key;
  const active = () => mounted.current && generation === currentSessionGeneration();
  const savedLocation = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const d = useData();
  const reviewedRevision = useRef(existing?.revision);
  const { periode, setPeriode } = usePeriod();
  const latestPeriod = useRef(periode);
  latestPeriod.current = periode;
  const nav = useNavigate();
  const reduced = useReducedMotion();
  const linked = mode === "edit" && existing?.contrepassationDeId !== null && existing?.contrepassationDeId !== undefined;
  const reversing = mode === "reverse";
  const original = linked ? d.ecritures.find((entry) => entry.id === existing.contrepassationDeId) : reversing ? existing : null;
  const originalJournal = d.journaux.find((item) => item.id === original?.journalId);
  const directReversal = reversing ? contrepassationDirecte(existing, d.ecritures) : null;
  const initialJournal =
    d.journaux.find((j) => j.codeJournal === (reversing ? "OD" : "VE")) ?? d.journaux[0];
  const currentDate = todayCasablanca();
  const initialDate = currentDate.startsWith(periode) ? currentDate : "";
  const [date, setDate] = useState(reversing ? initialDate : existing?.dateEcriture ?? initialDate);
  const [journal, setJournal] = useState(
    (reversing ? null : existing?.journalId) ?? initialJournal?.id ?? "",
  );
  const [reference, setReference] = useState(reversing ? "" : existing?.referencePiece ?? "");
  const [documentDate, setDocumentDate] = useState(reversing ? "" : existing?.datePiece ?? "");
  const [label, setLabel] = useState(reversing
    ? `Contrepassation de ${numeroDefinitif(existing, originalJournal)}` : existing?.libelleEcriture ?? "");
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
  const [confirmedEntry, setConfirmedEntry] = useState(null);
  const [reviewVersion, setReviewVersion] = useState(0);
  const entryMissing = mode === "edit" && d.fraicheur === "fresh" && !currentEntry;
  const entryReadOnly = mode === "edit" && currentEntry?.validatedAt !== null && currentEntry;
  const revisionChanged = mode === "edit" && currentEntry &&
    currentEntry.revision !== reviewedRevision.current;
  const locked = busy || d.mutationEnCours || saved || entryMissing || entryReadOnly ||
    revisionChanged || Boolean(directReversal) || d.fraicheur !== "fresh" || d.reviewRequired;
  const baseline = useRef(null);
  const snapshot = JSON.stringify({ date, journal, reference, documentDate, label, lignesSaisie });
  if (baseline.current === null) baseline.current = snapshot;
  const dirty = !saved && snapshot !== baseline.current;
  const blocker = useBlocker(() => actionInFlight.current || dirty);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (actionInFlight.current) { blocker.reset(); return; }
      if (window.confirm("Abandonner les modifications non enregistrées ?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  useEffect(() => {
    if (saved && savedLocation.current === location.key && active()) {
      const target = reversing ? `/ecritures?detail=${confirmedEntry.id}` : "/ecritures";
      const t = setTimeout(() => {
        if (active() && latestLocation.current === savedLocation.current) nav(target);
      }, reduced ? 100 : 1700);
      return () => clearTimeout(t);
    }
  }, [saved, nav, reduced, reversing, confirmedEntry, location.key]);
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
  const entryFields = {
    dateEcriture: date,
    referencePiece: reference.trim() || null,
    datePiece: documentDate || null,
    libelleEcriture: label.trim(),
    journalId: journal,
  };
  const validationErrors = validerEcriture({
    ...entryFields, lignes: lignesCalculees,
  }, d.comptes, d.journaux);
  const change = (i, k, v) => {
    setLignesSaisie((ls) =>
      ls.map((line, index) => {
        if (index !== i) return line;
        const updated = { ...line, [k]: v };
        return k === "debit" || k === "credit" ? changerMontant(line, k, v) : updated;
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
    if (!active() || actionInFlight.current || locked || d.reviewRequired || d.fraicheur !== "fresh") return;
    const entry = {
        ...(mode === "edit" ? { id: existing.id, revision: reviewedRevision.current } : {}),
        ...(linked ? { contrepassationDeId: existing.contrepassationDeId } : {}),
        ...entryFields,
      },
      errs = validerEcriture({ ...entry, lignes: lignesCalculees }, d.comptes, d.journaux);
    setErrors(errs.map((e) => e.message));
    setFieldErrors(Object.fromEntries(errs.map((e) => [e.champ, e.message])));
    focusValidation.current = true;
    if (errs.length) return;
    if (reversing && !window.confirm("Créer un brouillon distinct avec les mouvements inversés ? L’écriture d’origine reste inchangée et validée.")) return;
    actionInFlight.current = true;
    setBusy(true);
    const submittedLocation = location.key;
    const submittedPeriod = periode;
    const currentRequest = () => active() && latestLocation.current === submittedLocation;
    try {
      let confirmed;
      if (reversing) {
        confirmed = await d.contrepasserEcriture(existing.id, entry);
      } else if (mode === "edit") {
        confirmed = await d.modifierEcriture(linked ? entry : { ...entry, lignes: lignesCalculees });
      } else {
        confirmed = await d.creerEcriture({ ...entry, lignes: lignesCalculees });
      }
      if (!currentRequest()) return;
      setConfirmedEntry(confirmed);
      if (latestPeriod.current === submittedPeriod) setPeriode(confirmed.dateEcriture.slice(0, 7));
      savedLocation.current = submittedLocation;
      setSaved(true);
    } catch (e) {
      if (!currentRequest()) return;
      if ([404, 409, 412].includes(traduireErreur(e).statut)) {
        try { await d.rafraichir(); } catch { /* The register banner offers a retry. */ }
      }
      if (!currentRequest()) return;
      const result = lireErreurFormulaire(e, {
        debitCentimes: "debit",
        creditCentimes: "credit",
      });
      setErrors([result.message]);
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      actionInFlight.current = false;
      if (active()) setBusy(false);
    }
  };
  const example = () => {
    if (!active() || actionInFlight.current || locked) return;
    const hasDraft = Boolean(
      existing || dirty,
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
    if (!client || !sales || !vat || !salesJournal) {
      setErrors(["Exemple indisponible : comptes ou journal de vente manquants."]);
      return;
    }
    setJournal(salesJournal.id);
    setReference("");
    setDocumentDate("");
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
      {mode === "edit" && (entryMissing || entryReadOnly || revisionChanged) && (
        <div role="alert" className="error">
          {entryMissing ? "Ce brouillon a été supprimé. Votre saisie reste visible, mais ne peut plus être enregistrée." :
            entryReadOnly ? "Cette écriture est maintenant validée. Votre saisie reste visible en lecture seule." :
              <>Ce brouillon a été modifié depuis votre dernière vérification. Consultez la version actualisée.
                <details>
                  <summary>Examiner la version enregistrée</summary>
                  <p>Date comptable : {currentEntry.dateEcriture} · Journal : {d.journaux.find((item) => item.id === currentEntry.journalId)?.codeJournal}</p>
                  <p>Pièce : {currentEntry.referencePiece ?? "sans référence"} · Date de pièce : {currentEntry.datePiece ?? "non renseignée"}</p>
                  <p>Libellé : {currentEntry.libelleEcriture}</p>
                  <ul>{currentEntry.lignes.map((line) => (
                    <li key={line.id}>
                      {d.comptes.find((account) => account.id === line.compteId)?.numeroCompte ?? "Compte indisponible"} ·
                      Débit {formatMoney(line.debitCentimes)} · Crédit {formatMoney(line.creditCentimes)}
                    </li>
                  ))}</ul>
                </details>
                <Button type="button" disabled={busy || d.mutationEnCours || d.fraicheur !== "fresh"} onClick={() => {
                  if (!active() || actionInFlight.current || d.mutationEnCours || d.fraicheur !== "fresh") return;
                  reviewedRevision.current = currentEntry.revision;
                  setReviewVersion((version) => version + 1);
                  d.confirmerRevue();
                }}>J’ai vérifié la version actualisée et souhaite conserver ma saisie</Button>
              </>}
        </div>
      )}
      {reversing && directReversal && <div role="alert" className="error">
        Une contrepassation existe déjà pour cette écriture. Consultez-la avant de poursuivre.
        <Link to={`/ecritures?detail=${directReversal.id}`}>Voir la contrepassation</Link>
      </div>}
      <PageHeader
        titre={reversing ? "Créer une contrepassation" : linked ? "Modifier le brouillon de contrepassation" :
          mode === "edit" ? "Modifier le brouillon" : "Nouvelle écriture"}
        description={reversing
          ? "Une écriture de contrepassation distincte sera créée. L’écriture d’origine restera validée et inchangée."
          : linked ? "Brouillon de contrepassation : seuls le journal, les dates, le libellé et la pièce sont modifiables."
            : "Brouillon non comptabilisé. Saisissez un débit ou un crédit par ligne."}
        actions={
          !linked && !reversing && <Button type="button" disabled={locked} onClick={example}>
            <Sparkles size={16} />
            Préremplir avec un exemple
          </Button>
        }
      />
      {original && <p className="muted">Écriture d’origine : <Link to={`/ecritures?detail=${original.id}`}>
        {numeroDefinitif(original, originalJournal)}
      </Link></p>}
      <div className="form-grid">
        <div className="form-main">
          <fieldset disabled={locked} className="entry-editable" data-review-version={reviewVersion}>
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
                Date comptable
                <DateInput
                  label="Date comptable"
                  calendarLabel="Choisir la date comptable dans le calendrier"
                  value={date}
                  invalid={Boolean(fieldErrors.dateEcriture)}
                  errorId="entry-date-error"
                  onChange={(value) => {
                    setDate(value);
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
                Référence de pièce
                <input
                  className="input"
                  aria-label="Référence de pièce"
                  value={reference}
                  aria-invalid={Boolean(fieldErrors.referencePiece)}
                  aria-describedby={fieldErrors.referencePiece
                    ? "entry-reference-help entry-reference-error" : "entry-reference-help"}
                  onChange={(e) => {
                    setReference(e.target.value);
                    setFieldErrors((errors) => ({
                      ...errors,
                      referencePiece: undefined,
                    }));
                  }}
                />
                <small id="entry-reference-help" className="muted">Facultative pour le brouillon, requise pour la validation.</small>
                {fieldErrors.referencePiece && (
                  <small id="entry-reference-error" className="field-error">
                    {fieldErrors.referencePiece}
                  </small>
                )}
              </label>
              <label className="label">
                Date de pièce
                <DateInput
                  label="Date de pièce"
                  calendarLabel="Choisir la date de pièce dans le calendrier"
                  descriptionId="entry-document-date-help"
                  value={documentDate}
                  invalid={Boolean(fieldErrors.datePiece)}
                  errorId="entry-document-date-error"
                  onChange={(value) => {
                    setDocumentDate(value);
                    setFieldErrors((errors) => ({ ...errors, datePiece: undefined }));
                  }}
                />
                <small id="entry-document-date-help" className="muted">Facultative pour le brouillon, requise pour la validation.</small>
                {fieldErrors.datePiece && (
                  <small id="entry-document-date-error" className="field-error">{fieldErrors.datePiece}</small>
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
          {!reversing && <div className="glass card">
            <header className="row-between entry-lines-header">
              <h2>Lignes</h2>
              <span className="muted">{linked ? "Lignes de contrepassation · non modifiables" : "Montants en DH · format 1 200,00"}</span>
            </header>
            <fieldset disabled={linked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <div className="entry-lines">
              {lignesSaisie.map((l, i) => (
                <div className="entry-line" key={l.id} ref={(element) => {
                  if (element && lineToFocus.current === l.id) {
                    element.querySelector('[role="combobox"]')?.focus();
                    lineToFocus.current = null;
                  }
                }}>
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
                      <span className="entry-amount-label muted" aria-hidden="true">{k === "debit" ? "Débit" : "Crédit"}</span>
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
                  {!linked && <button
                    className="icon-btn"
                    type="button"
                    disabled={lignesSaisie.length <= 2}
                    aria-label={"Supprimer ligne " + (i + 1)}
                    onClick={() => {
                      lineToFocus.current = (lignesSaisie[i + 1] ?? lignesSaisie[i - 1]).id;
                      setLignesSaisie((ls) => ls.filter((x) => x.id !== l.id));
                      setFieldErrors({});
                    }}
                  >
                    <Trash2 size={15} />
                  </button>}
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
            </fieldset>
            <footer className="entry-lines-footer row-between">
              {!linked && <Button
                type="button"
                onClick={() => {
                  const line = empty();
                  lineToFocus.current = line.id;
                  setLignesSaisie((ls) => [...ls, line]);
                }}
              >
                <Plus size={15} />
                Ajouter une ligne
              </Button>}
              <div className="mono">
                {montantsInvalides && <small className="muted">Totaux provisoires · certaines lignes sont exclues</small>}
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
          </div>}
          </fieldset>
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
              disabled={busy || d.mutationEnCours}
              onClick={() => { if (!actionInFlight.current) nav("/ecritures"); }}
            >
              Annuler
            </Button>
            <MagneticButton
              type="submit"
              variant="primary"
              aria-label={reversing ? "Créer le brouillon de contrepassation" : "Enregistrer le brouillon"}
              disabled={locked}
            >
              <Check size={16} />
              {busy ? "Enregistrement…" : reversing ? "Créer le brouillon de contrepassation" : "Enregistrer le brouillon"}
            </MagneticButton>
          </div>
        </div>
        {!reversing && <aside className="glass card balance-summary">
          <header className="row-between">
            <h2>Équilibre</h2>
            <span className="muted">Débit = Crédit</span>
          </header>
          <BalanceRing etat={{ ...etatBalance, equilibree: validationErrors.length === 0,
            incomplete: montantsInvalides || (etatBalance.equilibree && validationErrors.length > 0),
            vide: montantsInvalides || etatBalance.vide }} large />
          {montantsInvalides && (
            <p className="rose" aria-live="polite">
              Certaines lignes sont invalides ou hors limite. Totaux provisoires : l’équilibre ne peut pas être confirmé.
            </p>
          )}
          <p className="muted" role="status">
            {lignesSaisie.every((line) => !line.compteId && !line.debit && !line.credit) && !label.trim()
              ? "Formulaire vide"
              : montantsInvalides ? "Montants invalides"
                : lignesSaisie.some((line) => !line.compteId || (!line.debit && !line.credit))
                  ? "Certaines lignes sont incomplètes"
                  : !etatBalance.equilibree ? "Écriture déséquilibrée"
                    : validationErrors.length ? "Champs du brouillon incomplets ou invalides"
                      : "Écriture équilibrée · prête à être enregistrée comme brouillon"}
          </p>
          <div className="tax-pair">
            <div>
              <span className="muted">Débit{montantsInvalides ? " provisoire" : ""}</span>
              <p className="mono">{formatMoney(totauxSaisie.debitCentimes)}</p>
            </div>
            <div>
              <span className="muted">Crédit{montantsInvalides ? " provisoire" : ""}</span>
              <p className="mono">{formatMoney(totauxSaisie.creditCentimes)}</p>
            </div>
          </div>
        </aside>}
      </div>
      {saved && (
        <>
          <span className="sr-only" role="status">{reversing ? "Brouillon de contrepassation créé" : "Brouillon enregistré"} (non comptabilisé)</span>
          <FlowBeams
            reference={reversing ? "Brouillon de contrepassation créé" : "Brouillon enregistré (non comptabilisé)"}
            flux={preparerFlux(confirmedEntry.lignes, d.comptes)}
          />
          <ParticleBurst />
        </>
      )}
    </form>
  );
}
