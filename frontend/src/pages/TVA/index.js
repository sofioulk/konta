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
      <p className={company ? undefined : "print-only"}>{company || "Entreprise non renseignée"}</p>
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
      <p className="print-only">Imprimé le <time data-print-time /></p>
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
  const [recovering, setRecovering] = useState(false);
  const recovery = d.tvaRecovery;
  const recoveryRequired = recovery.kind !== "none";
  const [message, setMessage] = useState("");
  const historyVersion = useRef(0);
  const historyLoaded = useRef(false);
  const historyFresh = useRef(false);
  const mounted = useRef(false);
  const submitting = useRef(false);
  const recoveryInFlight = useRef(false);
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
  latest.current = { ...reviewed, valid, mutationEnCours: d.mutationEnCours, actualisation: d.actualisation };
  const matches = (review) =>
    review &&
    latest.current.valid &&
    ["periode", "comptes", "journaux", "ecritures"].every(
      (key) => review[key] === latest.current[key],
    );
  const canGenerate = valid && !busy && !recovering && !recoveryRequired && !d.mutationEnCours;

  const loadHistory = useCallback(async () => {
    historyFresh.current = false;
    const version = ++historyVersion.current;
    const current = () =>
      mounted.current &&
      generation === currentSessionGeneration() &&
      version === historyVersion.current;
    setHistory((old) => ({ ...old, state: "loading", error: "" }));
    try {
      const items = await d.chargerHistoriqueTva();
      if (!current()) return false;
      historyLoaded.current = true;
      historyFresh.current = true;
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
  }, [d.chargerHistoriqueTva, generation]);

  useEffect(() => {
    mounted.current = true;
    void loadHistory();
    return () => {
      mounted.current = false;
      historyFresh.current = false;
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
      recoveryInFlight.current ||
      !active() ||
      recoveryRequired ||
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

  const refreshRecovery = async () => {
    if (!active() || recoveryInFlight.current || submitting.current ||
        latest.current.actualisation || latest.current.mutationEnCours) return;
    recoveryInFlight.current = true;
    setRecovering(true);
    try {
      const refreshed = await loadHistory();
      if (!active()) return;
      if (!refreshed) {
        setMessage("L’historique TVA n’a pas pu être actualisé. La confirmation de reprise reste bloquée.");
        return;
      }
      await d.rafraichir();
      if (active()) setMessage("Historique TVA et registre actualisés. Examinez-les avant de confirmer la reprise.");
    } catch (error) {
      if (active()) setMessage(`Reprise non confirmée. ${traduireErreur(error).message}`);
    } finally {
      recoveryInFlight.current = false;
      if (active()) setRecovering(false);
    }
  };

  const confirmRecovery = () => {
    if (!active() || recoveryInFlight.current || submitting.current || !historyFresh.current) {
      if (active()) setMessage("Attendez l’actualisation de l’historique TVA et du registre avant de confirmer.");
      return;
    }
    try {
      // The context checks the session, marker, fresh history and idle register,
      // then clears only the TVA review after successful local cleanup.
      d.confirmerResultatTva();
      setMessage("Historique examiné. Toute nouvelle génération demande une nouvelle confirmation et crée un instantané distinct.");
    } catch (error) {
      if (active()) setMessage(traduireErreur(error).message);
    }
  };

  const recoveryMessage = {
    pending: "Génération en cours. Attendez sa réponse avant toute autre action TVA.",
    uncertain: "Résultat de génération incertain. Vérifiez l’historique avant toute nouvelle confirmation.",
    cleanup: "Instantané TVA enregistré et consultable. Le nettoyage du suivi local a échoué ; la génération reste bloquée jusqu’à résolution de ce problème local.",
    storage: "Le suivi local de génération est indisponible. Rétablissez le stockage du navigateur, puis actualisez et vérifiez l’historique avant de confirmer la reprise.",
    restored: "Un suivi de génération précédent doit être vérifié. Actualisez l’historique et le registre avant de confirmer la reprise.",
  }[recovery.kind];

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
              if (!canGenerate || submitting.current || recoveryInFlight.current) return;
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
      {recoveryRequired && (
        <div className="tax-notice">
          <p>{recoveryMessage}</p>
          <Button
            data-noprint
            disabled={busy || recovering || d.actualisation || d.mutationEnCours}
            onClick={() => void refreshRecovery()}
          >
            {recovering ? "Vérification en cours…" : "Actualiser pour vérifier"}
          </Button>
          <Button
            data-noprint
            disabled={
              busy ||
              recovering ||
              history.state !== "fresh" ||
              d.fraicheur !== "fresh" ||
              d.actualisation ||
              d.mutationEnCours
            }
            onClick={confirmRecovery}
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
            disabled={history.state === "loading" || busy || recovering}
            onClick={() => {
              if (active() && !submitting.current && !recoveryInFlight.current)
                void loadHistory();
            }}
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
