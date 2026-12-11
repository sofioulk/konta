import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Sparkles, Printer, History, Lock, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ReportState } from "@/components/ui/StateView";
import { usePeriod } from "@/context/PeriodContext";
import { useAuth } from "@/context/AuthContext";
import { useRapports } from "@/hooks/useRapports";
import { accountingService } from "@/services";
import { currentSessionGeneration } from "@/services/api/httpClient";
import { traduireErreur } from "@/services/errors";
import { formatMoney } from "@/utils/money";
import { formatDate, periodLabel } from "@/utils/dates";

const notice =
  "Informations comptables indicatives, sans valeur de déclaration fiscale officielle.";

function Amounts({ snapshot }) {
  return (
    <dl className="tva-amounts">
      {[
        ["TVA facturée nette", snapshot.tvaCollecteeCentimes],
        ["TVA récupérable nette", snapshot.tvaDeductibleCentimes],
        ["Écart net indicatif", snapshot.montantNetCentimes],
      ].map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className="mono">{formatMoney(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function StoredSnapshot({ snapshot, company }) {
  return (
    <article>
      <h2>Instantané TVA</h2>
      {company && <p>{company}</p>}
      <p>
        Du {formatDate(snapshot.periodeDebut)} au{" "}
        {formatDate(snapshot.periodeFin)}
      </p>
      <p>
        Généré le{" "}
        {new Intl.DateTimeFormat("fr-FR", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone: "Africa/Casablanca",
        }).format(new Date(snapshot.dateGeneration))}{" "}
        · Africa/Casablanca
      </p>
      <p>Devise : MAD (DH)</p>
      <Amounts snapshot={snapshot} />
      <p>{notice}</p>
    </article>
  );
}

export default function TVA() {
  const { utilisateur } = useAuth();
  const generation = currentSessionGeneration();
  return (
    <TvaSession
      key={`${utilisateur.id}:${generation}`}
      utilisateur={utilisateur}
      generation={generation}
    />
  );
}

function TvaSession({ utilisateur, generation }) {
  const d = useRapports();
  const { periode, erreurPeriode } = usePeriod();
  const [history, setHistory] = useState({
    items: [],
    state: "loading",
    error: "",
  });
  const [confirmation, setConfirmation] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const uncertain = d.tvaOutcomeUncertain;
  const [message, setMessage] = useState("");
  const historyVersion = useRef(0);
  const historyLoaded = useRef(false);
  const mounted = useRef(false);
  const submitting = useRef(false);
  const active = () =>
    mounted.current && generation === currentSessionGeneration();
  const valid = !erreurPeriode && d.etatRapport === "valid" && !!d.tva;
  // Consent belongs to the reviewed register, even when a reload yields identical totals.
  const reviewed = {
    periode,
    comptes: d.comptes,
    journaux: d.journaux,
    ecritures: d.ecritures,
  };
  const latest = useRef();
  latest.current = { ...reviewed, valid, mutationEnCours: d.mutationEnCours };
  const matches = (review) =>
    review &&
    latest.current.valid &&
    ["periode", "comptes", "journaux", "ecritures"].every(
      (key) => review[key] === latest.current[key],
    );
  const canGenerate = valid && !busy && !uncertain && !d.mutationEnCours;

  const loadHistory = useCallback(async () => {
    const version = ++historyVersion.current;
    const current = () =>
      mounted.current &&
      generation === currentSessionGeneration() &&
      version === historyVersion.current;
    setHistory((old) => ({ ...old, state: "loading", error: "" }));
    try {
      const items = await accountingService.listerDeclarationsTva(
        utilisateur.id,
      );
      if (!current()) return false;
      historyLoaded.current = true;
      setHistory({ items, state: "fresh", error: "" });
      return true;
    } catch (error) {
      if (current())
        setHistory((old) => ({
          ...old,
          state: historyLoaded.current ? "stale" : "unavailable",
          error: traduireErreur(error).message,
        }));
      return false;
    }
  }, [utilisateur.id, generation]);

  useEffect(() => {
    mounted.current = true;
    void loadHistory();
    return () => {
      mounted.current = false;
      historyVersion.current++;
    };
  }, [loadHistory]);
  useEffect(() => {
    setConfirmation(null);
  }, [periode, erreurPeriode, d.comptes, d.journaux, d.ecritures, valid]);
  useEffect(() => {
    if (erreurPeriode)
      document.querySelector('select[aria-label="Période"]')?.focus();
  }, [erreurPeriode]);

  const generate = async () => {
    if (
      submitting.current ||
      !active() ||
      uncertain ||
      !matches(confirmation) ||
      latest.current.mutationEnCours
    )
      return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    const request = confirmation.request;
    setConfirmation(null);
    try {
      const saved = await d.creerDeclarationTva(request);
      if (!active()) return;
      setSelected(saved);
      setMessage("Instantané TVA enregistré.");
      const refreshed = await loadHistory();
      if (active() && !refreshed)
        setMessage(
          "Instantané TVA enregistré. L’historique n’a pas pu être actualisé ; ne relancez pas la génération pour cette raison.",
        );
    } catch (error) {
      if (!active()) return;
      const translated = traduireErreur(error);
      if (
        translated.statut === 409 &&
        translated.donnees?.code === "TVA_PREVIEW_CHANGED"
      ) {
        setMessage(
          "La prévisualisation TVA a changé. Actualisation du registre ; examinez les nouveaux montants et confirmez à nouveau.",
        );
        try {
          await d.rafraichir();
        } catch {
          /* ReportState displays the unavailable register. */
        }
      } else if (
        translated.statut == null ||
        translated.statut >= 500 ||
        translated.statut === 408
      ) {
        setMessage(
          "Résultat incertain : un instantané a peut-être été enregistré. Consultez l’historique actualisé avant de décider d’une nouvelle génération. Aucun renvoi automatique.",
        );
        await loadHistory();
      } else {
        setMessage(translated.message);
      }
    } finally {
      submitting.current = false;
      if (active()) setBusy(false);
    }
  };

  return (
    <div className="page tva-page">
      <PageHeader
        titre="Instantanés TVA"
        description={`Situation de ${periodLabel(periode)} · comptes 4455 et 3455`}
        actions={
          <Button
            variant="primary"
            disabled={!canGenerate}
            onClick={() => {
              if (!canGenerate || submitting.current) return;
              setConfirmation({
                ...reviewed,
                request: {
                  periodeDebut: d.bornes.debut,
                  periodeFin: d.bornes.fin,
                  tvaFactureeAttendueCentimes: d.tva.tvaCollecteeCentimes,
                  tvaRecuperableAttendueCentimes: d.tva.tvaDeductibleCentimes,
                },
                snapshot: { ...d.tva },
              });
            }}
          >
            <Sparkles size={16} />
            {busy ? "Génération en cours…" : "Générer un instantané TVA"}
          </Button>
        }
      />
      <div className="tax-notice">
        <Info size={16} />
        <span>{notice}</span>
      </div>
      <section
        className="glass card"
        aria-label="Prévisualisation mensuelle TVA"
      >
        <h2>Prévisualisation mensuelle · {periodLabel(periode)}</h2>
        {erreurPeriode ? (
          <p id="tva-period-error" role="alert">{erreurPeriode}</p>
        ) : d.etatRapport !== "valid" ? (
          <ReportState rapport={d} />
        ) : !d.tva ? (
          <p role="alert">TVA indisponible : {d.erreurTva}</p>
        ) : (
          <>
            <Amounts snapshot={d.tva} />
            {!d.entries.length && (
              <p className="muted">
                Aucune écriture validée sur ce mois. Montants nuls vérifiés sur
                le registre disponible.
              </p>
            )}
          </>
        )}
      </section>
      {message && <p role="status">{message}</p>}
      {uncertain && (
        <div className="tax-notice">
          <p>
            Résultat de génération incertain. Vérifiez l’historique avant toute
            nouvelle confirmation.
          </p>
          <Button
            disabled={busy || d.actualisation || d.mutationEnCours}
            onClick={async () => {
              await loadHistory();
              try {
                await d.rafraichir();
              } catch {
                /* Keep reconciliation blocked. */
              }
            }}
          >
            Actualiser pour vérifier
          </Button>
          <Button
            disabled={
              busy ||
              history.state !== "fresh" ||
              d.fraicheur !== "fresh" ||
              d.actualisation ||
              d.mutationEnCours
            }
            onClick={() => {
              d.confirmerRevue();
            if (!d.confirmerResultatTva()) {
              setMessage("Le stockage de suivi est indisponible. La génération reste bloquée.");
              return;
            }
              setMessage(
                "Historique examiné. Toute nouvelle génération demande une nouvelle confirmation et crée un instantané distinct.",
              );
            }}
          >
            J’ai vérifié l’historique, autoriser une nouvelle confirmation
          </Button>
        </div>
      )}
      <section className="glass card" data-noprint>
        <h2 className="row-between">
          <span className="history-title">
            <History size={17} /> Historique des instantanés
          </span>
          <Button
            disabled={history.state === "loading" || busy}
            onClick={() => void loadHistory()}
          >
            Actualiser l’historique
          </Button>
        </h2>
        {history.state === "loading" && (
          <p role="status">Chargement de l’historique…</p>
        )}
        {history.state === "stale" && (
          <p role="alert">
            Historique non actualisé : les données affichées sont anciennes.{" "}
            {history.error}
          </p>
        )}
        {history.state === "unavailable" && (
          <p role="alert">Historique indisponible. {history.error}</p>
        )}
        {history.items.map((h) => (
          <div className="snapshot-row" key={h.id}>
            <Lock size={16} />
            <div>
              <strong>
                Récapitulatif du {formatDate(h.periodeDebut)} au{" "}
                {formatDate(h.periodeFin)}
              </strong>
              <p className="muted mono">
                Figé le {formatDate(h.dateGeneration)}
              </p>
            </div>
            <span className="mono">
              TVA facturée nette {formatMoney(h.tvaCollecteeCentimes)} · TVA
              récupérable nette {formatMoney(h.tvaDeductibleCentimes)} · Écart
              net indicatif {formatMoney(h.montantNetCentimes)}
            </span>
            <Button onClick={() => setSelected(h)}>Consulter</Button>
          </div>
        ))}
        {history.state === "fresh" && !history.items.length && (
          <p className="muted">Aucun instantané enregistré.</p>
        )}
      </section>
      {confirmation && matches(confirmation) && !busy && (
        <Dialog
          titre="Confirmer l’instantané TVA"
          fermer={() => setConfirmation(null)}
        >
          <p>
            Du {formatDate(confirmation.request.periodeDebut)} au{" "}
            {formatDate(confirmation.request.periodeFin)}
          </p>
          <Amounts snapshot={confirmation.snapshot} />
          <p>
            {notice} Chaque confirmation crée un instantané distinct, même pour
            le même mois.
          </p>
          <Button variant="primary" onClick={() => void generate()}>
            Confirmer et enregistrer
          </Button>
          <Button onClick={() => setConfirmation(null)}>Annuler</Button>
        </Dialog>
      )}
      {selected && (
        <>
          <Dialog
            titre="Consulter l’instantané TVA"
            fermer={() => setSelected(null)}
          >
            <StoredSnapshot
              snapshot={selected}
              company={utilisateur.nomEntreprise}
            />
            <Button onClick={() => window.print()}>
              <Printer size={16} />
              Imprimer cet instantané
            </Button>
          </Dialog>
          {createPortal(
            <div className="tva-print-document">
              <StoredSnapshot
                snapshot={selected}
                company={utilisateur.nomEntreprise}
              />
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  );
}
