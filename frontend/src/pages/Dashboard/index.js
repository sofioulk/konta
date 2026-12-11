import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookText,
  Scale,
  Receipt,
  Plus,
  ShieldCheck,
  Command,
} from "lucide-react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { NumberTicker } from "@/components/motion/NumberTicker";
import { BalanceRing } from "@/components/motion/BalanceRing";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { ReportState } from "@/components/ui/StateView";
import { MovementsChart, Sparkline } from "@/components/charts/MovementsChart";
import { JournalDonut } from "@/components/charts/JournalDonut";
import { useRapports } from "@/hooks/useRapports";
import { useAuth } from "@/context/AuthContext";
import { etatEquilibre, journalColor, numeroDefinitif, totaux } from "@/domain/selectors";
import { formatAmount, formatMoney } from "@/utils/money";
import { formatDate, periodLabel } from "@/utils/dates";
export default function Dashboard() {
  const d = useRapports(),
    auth = useAuth(),
    nav = useNavigate();
  if (d.etatRapport !== "valid")
    return <div className="page"><ReportState rapport={d} /></div>;
  const etat = etatEquilibre(d.totaux.debitCentimes, d.totaux.creditCentimes);
  const draftCount = d.ecritures.filter((entry) => entry.validatedAt === null &&
    entry.dateEcriture >= d.bornes.debut && entry.dateEcriture <= d.bornes.fin).length;
  const billed = d.tva?.tvaCollecteeCentimes ?? 0;
  const recoverable = d.tva?.tvaDeductibleCentimes ?? 0;
  const comparableTva = billed >= 0 && recoverable >= 0 && (billed > 0 || recoverable > 0);
  // Normalize before adding: the sum of two safe monetary amounts can exceed MAX_SAFE_INTEGER.
  const largestTva = Math.max(billed, recoverable);
  const recoverableShare = comparableTva
    ? (recoverable / largestTva) / (billed / largestTva + recoverable / largestTva)
    : 0.5;
  const tvaBarLabel = comparableTva
    ? "Proportions comptables indicatives : TVA facturée nette et TVA récupérable nette, sans valeur fiscale."
    : "Barre neutre : proportions non représentées pour des montants nuls ou signés négatifs.";
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Bonjour, {auth.utilisateur?.nom.split(" ")[0]}</h1>
          <p>
            Situation de {auth.utilisateur?.nomEntreprise || "Mon entreprise"} · {periodLabel(d.periode)}
          </p>
        </div>
        <button
          className="btn hide-mobile"
          data-noprint
          onClick={() => dispatchEvent(new Event("konta-command"))}
        >
          <Command size={15} />
          Palette de commandes
        </button>
      </header>
        <div className="dashboard-grid">
          <SpotlightCard className="dashboard-situation">
            <div className="row-between">
              <h2>Situation de la période</h2>
              {(d.entries.length > 0 || !d.balance.equilibree) && (
                <span
                  className={d.balance.equilibree ? "badge integrity" : "error"}
                  role="status"
                >
                  <ShieldCheck size={14} />
                  {d.balance.equilibree
                    ? "Débit = Crédit"
                    : "Anomalie comptable"}
                </span>
              )}
            </div>
            <div className="situation-kpis">
              {[
                {
                  label: "Total débits",
                  v: d.totaux.debitCentimes,
                  values: d.mouvements.map((m) => m.cumulCentimes),
                  color: "var(--fx-violet)",
                },
                {
                  label: "Total crédits",
                  v: d.totaux.creditCentimes,
                  values: d.mouvements.map((m) => m.cumulCentimes),
                  color: "var(--fx-cyan)",
                },
                {
                  label: "Écritures validées",
                  v: d.entries.length,
                  values: d.mouvements.map((m) => m.nombre),
                  color: "var(--green)",
                },
              ].map((m, i) => (
                <div key={m.label}>
                  <p className="muted">{m.label}</p>
                  <div className="kpi">
                    <NumberTicker
                      value={m.v}
                      format={i < 2 ? formatAmount : undefined}
                    />
                  </div>
                  <small className="muted">
                    {i < 2
                      ? "DH"
                      : d.entries.reduce((s, e) => s + e.lignes.length, 0) +
                        " lignes"}
                  </small>
                  {i === 2 && <small className="muted block">
                    {draftCount} brouillon{draftCount === 1 ? "" : "s"} sur la période
                  </small>}
                  <Sparkline values={m.values} color={m.color} />
                </div>
              ))}
              <BalanceRing etat={etat} />
            </div>
          </SpotlightCard>
          <SpotlightCard className="dashboard-tva">
            <div className="row-between">
              <h2>TVA indicative de la période</h2>
              <button className="text-btn" data-noprint onClick={() => nav("/tva")}>
                Détail
                <ArrowUpRight size={14} />
              </button>
            </div>
            {!d.tva && <p className="error" role="alert">TVA indisponible : {d.erreurTva}</p>}
            <p className="muted">Informations comptables indicatives, sans valeur de déclaration fiscale officielle.</p>
            {d.tva && (
              <div>
                <p className="muted">
                  Écart net indicatif
                </p>
                <div className="kpi">
                  <NumberTicker
                    value={d.tva.montantNetCentimes}
                    format={formatAmount}
                  />
                  <small className="muted"> DH</small>
                </div>
              </div>
            )}
            {d.tva && (
              <div className="tax-gauge" role="img" aria-label={tvaBarLabel} title={tvaBarLabel}>
                <span
                  style={{
                    transform: `scaleX(${recoverableShare})`,
                  }}
                />
              </div>
            )}
            {d.tva && (
              <div className="tax-pair">
                {[
                  ["TVA facturée nette", d.tva.tvaCollecteeCentimes],
                  ["TVA récupérable nette", d.tva.tvaDeductibleCentimes],
                ].map(([label, v]) => (
                  <div key={label}>
                    <span className="muted">{label}</span>
                    <p className="mono">{formatAmount(Number(v))}</p>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>
          <SpotlightCard className="dashboard-chart">
            <div className="row-between">
              <h2>Mouvements de la période</h2>
              <small className="muted">Volume cumulé des débits · DH</small>
            </div>
            {d.entries.length ? (
              <MovementsChart data={d.mouvements} />
            ) : (
              <div className="empty">Aucune écriture sur la période.</div>
            )}
          </SpotlightCard>
          <SpotlightCard className="dashboard-donut">
            <JournalDonut data={d.activite} />
          </SpotlightCard>
          <SpotlightCard className="dashboard-recent">
            <div className="row-between">
              <h2>Dernières écritures validées de la période</h2>
              <button className="text-btn" data-noprint onClick={() => nav("/ecritures")}>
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
                    onClick={() => nav(`/ecritures?detail=${encodeURIComponent(e.id)}`)}
                  >
                    <span
                      className="journal-tile"
                      style={{ color: journalColor(j?.codeJournal ?? "") }}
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
              <p className="muted">Aucune écriture sur la période.</p>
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
