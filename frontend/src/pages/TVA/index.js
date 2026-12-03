import { useEffect, useRef, useState } from "react";
import { Sparkles, Printer, History, Lock, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { HoloBadge } from "@/components/motion/HoloBadge";
import { useRapports } from "@/hooks/useRapports";
import { usePeriod } from "@/context/PeriodContext";
import { configuration, accountingService } from "@/services";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
import { formatMoney } from "@/utils/money";
import { formatDate, periodLabel } from "@/utils/dates";
import { useReducedMotion } from "@/hooks/useReducedMotion";
export default function TVA() {
  const errorRef = useRef(null);
  const focusError = useRef(false);
  const d = useRapports();
  const { erreurPeriode, setErreurPeriode } = usePeriod();
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();
  const [pendingSnapshot, setPendingSnapshot] = useState(null);
  const historyVersion = useRef(0);
  useEffect(() => {
    if (erreurPeriode)
      document.querySelector('select[aria-label="Période"]')?.focus();
  }, [erreurPeriode]);
  useEffect(() => {
    if (focusError.current && error) {
      errorRef.current?.focus();
      focusError.current = false;
    }
  }, [error]);
  useEffect(() => () => setErreurPeriode(""), []);
  useEffect(() => {
    setPreview(null);
  }, [d.bornes.debut]);
  useEffect(() => {
    if (!pendingSnapshot) return;
    const timer = setTimeout(
      () => {
        setPreview((current) =>
          current === pendingSnapshot.preview ? null : current,
        );
        setPendingSnapshot(null);
        setBusy(false);
        setMessage("Instantané figé enregistré");
      },
      reduced ? 0 : 680,
    );
    return () => clearTimeout(timer);
  }, [pendingSnapshot, reduced]);
  const loadHistory = async () => {
    const requestVersion = ++historyVersion.current;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const result = await accountingService.listerDeclarationsTva();
      if (requestVersion === historyVersion.current) setHistory(result);
    } catch (e) {
      if (requestVersion === historyVersion.current)
        setHistoryError(traduireErreur(e).message);
    } finally {
      if (requestVersion === historyVersion.current) setHistoryLoading(false);
    }
  };
  useEffect(() => {
    void loadHistory();
    return () => {
      historyVersion.current++;
    };
  }, []);
  const generate = () => {
    if (!d.tva) return;
    setMessage("");
    setErreurPeriode("");
    setPreview({
      periodeDebut: d.bornes.debut,
      periodeFin: d.bornes.fin,
      tvaCollecteeCentimes: d.tva.tvaCollecteeCentimes,
      tvaDeductibleCentimes: d.tva.tvaDeductibleCentimes,
      montantNetCentimes: d.tva.montantNetCentimes,
      dateGeneration: new Date().toISOString(),
    });
  };
  const save = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError("");
    focusError.current = false;
    try {
      const saved = await accountingService.creerDeclarationTva(preview);
      historyVersion.current++;
      setHistoryLoading(false);
      setHistory((current) =>
        current.some((item) => item.id === saved.id)
          ? current
          : [saved, ...current],
      );
      setPendingSnapshot({ saved, preview });
    } catch (e) {
      const result = lireErreurFormulaire(e);
      setError(result.message);
      const periodError = [result.champs.periodeDebut, result.champs.periodeFin]
        .filter(Boolean)
        .join(" ");
      focusError.current = !periodError;
      setErreurPeriode(periodError);
      setBusy(false);
    }
  };
  return (
    <div className="page tva-page">
      <PageHeader
        titre="TVA et déclarations"
        description={
          "Situation de " + periodLabel(d.periode) + " · comptes 4455 et 3455"
        }
        actions={
          <>
            <Button onClick={() => print()}>
              <Printer size={16} />
              Imprimer
            </Button>
            <Button
              variant="primary"
              onClick={generate}
              disabled={busy || !d.tva}
            >
              <Sparkles size={16} />
              Générer un récapitulatif TVA
            </Button>
          </>
        }
      />
      <div className="tax-notice">
        <Info size={16} />
        <span>
          Calcul indicatif basé sur les mouvements comptables enregistrés. Ce
          récapitulatif ne constitue pas une déclaration fiscale officielle.
        </span>
      </div>
      {error && (
        <div ref={errorRef} role="alert" className="error" tabIndex={-1}>
          {error}
        </div>
      )}
      {d.tvaErreur && (
        <div className="error" role="alert">
          {d.tvaErreur}
        </div>
      )}
      {message && (
        <div role="status" className="integrity badge">
          {message}
        </div>
      )}
      {d.tva && (
        <div className="grid-cards tax-metrics">
          {[
            ["TVA collectée · 4455", d.tva.tvaCollecteeCentimes],
            ["TVA déductible · 3455", d.tva.tvaDeductibleCentimes],
            [
              d.tva.montantNetCentimes >= 0
                ? "TVA nette à payer"
                : "Crédit de TVA",
              Math.abs(d.tva.montantNetCentimes),
            ],
          ].map(([l, v], i) => (
            <SpotlightCard key={l}>
              <p className="muted">{l}</p>
              <div className="metric">{formatMoney(Number(v))}</div>
              {i === 2 && (
                <div className="tax-gauge">
                  <span
                    style={{
                      transform:
                        "scaleX(" +
                        Math.min(
                          1,
                          Math.max(
                            0,
                            d.tva.tvaDeductibleCentimes /
                              Math.max(d.tva.tvaCollecteeCentimes, 1),
                          ),
                        ) +
                        ")",
                    }}
                  />
                </div>
              )}
            </SpotlightCard>
          ))}
        </div>
      )}
      {preview && (
        <div
          className={"tax-preview glass" + (pendingSnapshot ? " flying" : "")}
        >
          <header className="row-between">
            <div>
              <h2>KONTA — Récapitulatif TVA</h2>
              <p className="muted">
                {configuration.entreprise} ·{" "}
                {periodLabel(preview.periodeDebut.slice(0, 7))} · généré le{" "}
                {formatDate(preview.dateGeneration)}
              </p>
              {erreurPeriode && (
                <p id="tva-period-error" className="field-error">
                  {erreurPeriode} Sélectionnez une période, puis générez un
                  nouveau récapitulatif.
                </p>
              )}
            </div>
            <HoloBadge>Instantané figé</HoloBadge>
          </header>
          {[
            ["TVA collectée (4455)", preview.tvaCollecteeCentimes],
            ["TVA déductible (3455)", preview.tvaDeductibleCentimes],
            ["TVA nette", preview.montantNetCentimes],
            ["TVA à payer", Math.max(0, preview.montantNetCentimes)],
            ["Crédit de TVA", Math.max(0, -preview.montantNetCentimes)],
          ].map(([label, v]) => (
            <div key={label} className="tax-line">
              <span>{label}</span>
              <span className="mono">{formatMoney(Number(v))}</span>
            </div>
          ))}
          <p className="muted">
            Document interne indicatif — Non destiné au dépôt fiscal
          </p>
          <footer className="actions" data-noprint>
            <Button
              onClick={() => {
                setPreview(null);
                setErreurPeriode("");
              }}
              disabled={busy}
            >
              Fermer
            </Button>
            <Button variant="primary" disabled={busy} onClick={save}>
              <Lock size={15} />
              {busy ? "Enregistrement…" : "Enregistrer l’instantané"}
            </Button>
          </footer>
        </div>
      )}
      <section className="glass card" data-noprint>
        <h2 className="row-between">
          <span className="history-title">
            <History size={17} /> Historique des instantanés
          </span>
        </h2>
        {historyLoading && (
          <p className="muted" role="status">
            Chargement de l’historique…
          </p>
        )}
        {historyError && (
          <p className="error" role="alert">
            {historyError}{" "}
            <button className="btn" onClick={() => void loadHistory()}>
              Réessayer
            </button>
          </p>
        )}
        {history.length ? (
          history
            .filter((item) => item.id !== pendingSnapshot?.saved.id)
            .map((h) => (
              <div className="snapshot-row" key={h.id}>
                <Lock size={16} />
                <div>
                  <strong>
                    Récapitulatif {periodLabel(h.periodeDebut.slice(0, 7))}
                  </strong>
                  <p className="muted mono">
                    Figé le {formatDate(h.dateGeneration)}
                  </p>
                </div>
                <span className="mono">
                  Coll. {formatMoney(h.tvaCollecteeCentimes)} · Déd.{" "}
                  {formatMoney(h.tvaDeductibleCentimes)} · Net{" "}
                  {formatMoney(h.montantNetCentimes)}
                </span>
              </div>
            ))
        ) : !historyLoading && !historyError ? (
          <p className="muted">
            Aucun instantané enregistré. Générez un récapitulatif puis
            enregistrez-le pour le figer.
          </p>
        ) : null}
      </section>
    </div>
  );
}
