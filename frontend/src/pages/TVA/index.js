import { useEffect, useRef, useState } from "react";
import { Sparkles, Printer, History, Lock, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { usePeriod } from "@/context/PeriodContext";
import { accountingService } from "@/services";
import { traduireErreur } from "@/services/errors";
import { formatMoney } from "@/utils/money";
import { formatDate, periodLabel } from "@/utils/dates";
export default function TVA() {
  const { periode, erreurPeriode } = usePeriod();
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const historyVersion = useRef(0);
  useEffect(() => {
    if (erreurPeriode)
      document.querySelector('select[aria-label="Période"]')?.focus();
  }, [erreurPeriode]);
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
  return (
    <div className="page tva-page">
      <PageHeader
        titre="TVA et déclarations"
        description={
          "Situation de " + periodLabel(periode) + " · comptes 4455 et 3455"
        }
        actions={
          <>
            <Button onClick={() => print()}>
              <Printer size={16} />
              Imprimer
            </Button>
            <Button
              variant="primary"
              disabled
            >
              <Sparkles size={16} />
              Génération TVA à venir
            </Button>
          </>
        }
      />
      <div className="tax-notice">
        <Info size={16} />
        <span>
          Les instantanés existants sont consultables. La génération reste
          indisponible jusqu’à l’intégration du calcul serveur.
        </span>
      </div>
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
          history.map((h) => (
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
            Aucun instantané enregistré.
          </p>
        ) : null}
      </section>
    </div>
  );
}
