import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BookText,
  Scale,
  Receipt,
  Plus,
} from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { ReportState } from "@/components/ui/StateView";
import { PageHeader } from "@/components/layout/PageHeader";
import { MovementsChart } from "@/components/charts/MovementsChart";
import { JournalDonut } from "@/components/charts/JournalDonut";
import { AccountingSummaryCard } from "./AccountingSummaryCard";
import { TvaCard } from "./TvaCard";
import { useRapports } from "@/hooks/useRapports";
import { useAuth } from "@/context/AuthContext";
import { journalColor, numeroDefinitif, totaux } from "@/domain/selectors";
import { formatMoney } from "@/utils/money";
import { formatDate, periodLabel } from "@/utils/dates";
export default function Dashboard() {
  const d = useRapports(),
    auth = useAuth(),
    nav = useNavigate();
  if (d.etatRapport !== "valid")
    return <div className="page"><ReportState rapport={d} /></div>;
  return (
    <div className="page">
      <PageHeader
        titre={`Bonjour, ${auth.utilisateur?.nom.split(" ")[0] ?? ""}`}
        description={`${auth.utilisateur?.nomEntreprise || "Mon espace comptable"} · ${periodLabel(d.periode)}`}
      />
        <div className="dashboard-grid">
          <AccountingSummaryCard report={d} onDrafts={() => nav("/ecritures?statut=draft")} />
          <TvaCard tva={d.tva} error={d.erreurTva} onOpen={() => nav("/tva")} />
          <SpotlightCard className="dashboard-chart">
            <MovementsChart data={d.mouvements} />
          </SpotlightCard>
          <SpotlightCard className="dashboard-donut">
            <JournalDonut data={d.activite} />
          </SpotlightCard>
          <SpotlightCard className="dashboard-recent">
            <div className="row-between">
              <h2>Dernières écritures validées</h2>
              <button className="text-btn" data-noprint onClick={() => nav("/ecritures?statut=validated")}>
                Tout voir
                <ArrowRight size={14} />
              </button>
            </div>
            {d.entries
              .slice()
              .reverse()
              .slice(0, 5)
              .map((e) => {
                const j = d.journaux.find((j) => j.id === e.journalId);
                return (
                  <button
                    key={e.id}
                    className="recent-entry"
                    title={e.libelleEcriture}
                    onClick={() => nav(`/ecritures?detail=${encodeURIComponent(e.id)}`)}
                  >
                    <span
                      className="journal-tile"
                      style={{ color: `color-mix(in srgb, ${journalColor(j?.codeJournal ?? "")} 50%, var(--text))` }}
                    >
                      {j?.codeJournal}
                    </span>
                    <span className="recent-label">
                      <span>{e.libelleEcriture}</span>
                      <small className="mono muted">
                        {numeroDefinitif(e, j)} · {formatDate(e.dateEcriture)}
                      </small>
                    </span>
                    <span className="mono">
                      {formatMoney(totaux([e]).debitCentimes)}
                    </span>
                  </button>
                );
              })}
            {!d.entries.length && (
              <p className="muted">Aucune écriture validée sur la période.</p>
            )}
          </SpotlightCard>
          <SpotlightCard className="dashboard-actions" data-noprint>
            <h2>Actions rapides</h2>
            <div className="quick-actions">
              <MagneticButton
                variant="primary"
                onClick={() => nav("/ecritures/nouvelle")}
              >
                <Plus size={18} />
                Nouvelle écriture
                <ArrowRight size={16} />
              </MagneticButton>
              {[
                ["Journaux", "/journaux", BookOpen],
                ["Grand livre", "/grand-livre", BookText],
                ["Balance", "/balance-generale", Scale],
                ["TVA", "/tva", Receipt],
              ].map(([label, to, Icon]) => {
                const I = Icon;
                return (
                  <button
                    key={String(to)}
                    className="btn"
                    onClick={() => nav(String(to))}
                  >
                    <I size={17} />
                    {String(label)}
                  </button>
                );
              })}
            </div>
          </SpotlightCard>
        </div>
    </div>
  );
}
