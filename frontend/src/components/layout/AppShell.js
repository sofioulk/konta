import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  BookText,
  PenLine,
  LayoutDashboard,
  Library,
  Ellipsis,
  Moon,
  Receipt,
  Scale,
  ScrollText,
  Settings,
  Sun,
  Building2,
  Lock,
  LogOut,
  ChevronsLeft,
  Calendar,
  Search,
  Plus,
  ChevronRight,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { usePeriod } from "@/context/PeriodContext";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { CommandPalette } from "@/components/command/CommandPalette";
import { PageHeader } from "@/components/layout/PageHeader";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { periodLabel } from "@/utils/dates";
import { Logo } from "@/components/brand/Logo";
const nav = [
  {
    to: "/",
    label: "Tableau de bord",
    Icon: LayoutDashboard,
    group: "Pilotage",
  },
  {
    to: "/comptes",
    label: "Plan comptable",
    Icon: Library,
    group: "Référentiels",
  },
  { to: "/journaux", label: "Journaux", Icon: BookOpen, group: "Référentiels" },
  { to: "/ecritures", label: "Écritures", Icon: PenLine, group: "Saisie" },
  {
    to: "/journal-comptable",
    label: "Journal comptable",
    Icon: ScrollText,
    group: "États",
  },
  { to: "/grand-livre", label: "Grand livre", Icon: BookText, group: "États" },
  { to: "/balance-generale", label: "Balance", Icon: Scale, group: "États" },
  { to: "/tva", label: "TVA", Icon: Receipt, group: "Fiscalité" },
];
const years = Array.from({ length: 200 }, (_, index) => 2099 - index);
export function AppShell() {
  const { theme, toggle } = useTheme();
  const { periode, setPeriode, erreurPeriode } = usePeriod();
  const auth = useAuth();
  const data = useData();
  const blocked = data.fraicheur !== "fresh";
  const paletteBlocked = blocked || data.chargement || data.actualisation || data.mutationEnCours ||
    data.reviewRequired || auth.chargement || auth.deconnexionEnCours || auth.logoutUnconfirmed || auth.sessionChanged;
  const syncError = data.erreurActualisation || data.erreur;
  const companyName = auth.utilisateur?.nomEntreprise || "Mon entreprise";
  const [cmd, setCmd] = useState(false);
  const [more, setMore] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [collapsed, setCollapsed] = useState(() => innerWidth < 1100);
  const navTo = useNavigate();
  const loc = useLocation();
  const settingsPage = /^\/parametres\/?$/.test(loc.pathname);
  // Stored TVA snapshots remain consultable without an available accounting register.
  const contentBlocked = blocked && !settingsPage && !/^\/tva\/?$/.test(loc.pathname);
  const current = nav.find(({ to }) =>
    to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(to),
  );
  const moreActive = settingsPage || Boolean(current &&
    !["/", "/ecritures", "/grand-livre", "/tva"].includes(current.to));
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await auth.deconnexion();
      navTo("/connexion", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };
  useEffect(() => {
    if (paletteBlocked) setCmd(false);
    const open = () => { if (!paletteBlocked) setCmd(true); };
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!paletteBlocked) setCmd((v) => !v);
      }
    };
    addEventListener("keydown", key);
    addEventListener("konta-command", open);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("konta-command", open);
    };
  }, [paletteBlocked]);
  useEffect(() => {
    if (contentBlocked) setMore(false);
  }, [contentBlocked]);
  useEffect(() => {
    const preparePrint = () => {
      const now = new Date();
      const formatted = new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short", timeStyle: "medium", timeZone: "Africa/Casablanca",
      }).format(now);
      document.querySelectorAll("time[data-print-time]").forEach((element) => {
        element.dateTime = now.toISOString();
        element.textContent = `${formatted} (heure de Casablanca)`;
      });
    };
    addEventListener("beforeprint", preparePrint);
    return () => removeEventListener("beforeprint", preparePrint);
  }, []);
  const initials = auth.utilisateur?.nom
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2);
  return (
    <>
      <a className="skip-link" href="#main-content" data-noprint>Aller au contenu principal</a>
      <div className={"shell " + (collapsed ? "collapsed" : "")}>
        <aside id="main-sidebar" className="sidebar" data-noprint>
          <div className="sidebar-brand">
            <Logo compact={collapsed} />
            <button
              aria-label={
                collapsed
                  ? "Déplier la barre latérale"
                  : "Replier la barre latérale"
              }
              className="icon-btn"
              aria-expanded={!collapsed}
              aria-controls="main-sidebar"
              onClick={() => setCollapsed((v) => !v)}
            >
              <ChevronsLeft
                size={16}
                style={{ transform: collapsed ? "rotate(180deg)" : undefined }}
              />
            </button>
          </div>
          <div className="company">
            <span className="company-icon">
              <Building2 size={16} />
            </span>
            <div className="side-label">
              <strong title={companyName}>{companyName}</strong>
              <small className="muted">MAD · Plan comptable</small>
            </div>
            <Lock size={13} className="side-label muted" />
          </div>
          <nav className="nav" aria-label="Navigation principale">
            {nav.map(({ to, label, Icon, group }, i) => (
              <div key={to}>
                {(i === 0 || group !== nav[i - 1].group) && (
                  <div className="nav-label">{group}</div>
                )}
                <NavLink end={to === "/"} title={label} to={to}>
                  <Icon size={18} />
                  <span className="side-label">{label}</span>
                </NavLink>
              </div>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <NavLink
              className="settings-link"
              to="/parametres"
              aria-label="Paramètres"
            >
              <Settings size={18} />
              <span className="side-label">Paramètres</span>
            </NavLink>
            <div className="user-row">
              <span className="avatar">{initials}</span>
              <div className="side-label">
                <strong title={auth.utilisateur?.nom}>{auth.utilisateur?.nom}</strong>
                <small>{auth.utilisateur?.email}</small>
              </div>
              <button
                className="icon-btn"
                aria-label="Déconnexion"
                disabled={loggingOut}
                onClick={logout}
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar" data-noprint>
            <Logo className="mobile-brand" />
            <nav className="breadcrumbs" aria-label="Fil d’Ariane">
              <span title={companyName}>{companyName}</span>
              <ChevronRight size={14} />
              <span>{current?.group ?? "Compte"}</span>
              <ChevronRight size={14} />
              <strong>
                {loc.pathname.endsWith("nouvelle")
                  ? "Nouvelle écriture"
                  : loc.pathname.endsWith("modifier")
                    ? "Modifier l’écriture"
                    : loc.pathname.endsWith("contrepasser")
                      ? "Contrepasser l’écriture"
                    : loc.pathname === "/tva"
                      ? "Suivi de TVA"
                      : loc.pathname === "/balance-generale"
                        ? "Balance générale"
                        : (current?.label ?? "Paramètres")}
              </strong>
            </nav>
            <div className="top-actions">
              {!settingsPage && <label
                className={"period-select" + (erreurPeriode ? " invalid" : "")}
              >
                <Calendar size={15} />
                <select
                  className="period-year"
                  aria-label="Année"
                  value={periode.slice(0, 4)}
                  onChange={(event) =>
                    setPeriode(event.target.value + periode.slice(4))
                  }
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Période"
                  aria-invalid={Boolean(erreurPeriode)}
                  aria-describedby={
                    erreurPeriode ? "tva-period-error" : undefined
                  }
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                >
                  {Array.from({ length: 12 }, (_, index) => {
                    const month = `${periode.slice(0, 4)}-${String(index + 1).padStart(2, "0")}`;
                    return (
                      <option key={month} value={month}>
                        {periodLabel(month).replace(/\s+\d{4}$/, "")}
                      </option>
                    );
                  })}
                </select>
              </label>}
              <button
                className="btn search-trigger"
                aria-label="Rechercher (Ctrl+K ou Commande+K)"
                disabled={paletteBlocked}
                onClick={() => { if (!paletteBlocked) setCmd(true); }}
              >
                <Search size={15} />
                <span className="hide-mobile">
                  Rechercher… <kbd>Ctrl/⌘ K</kbd>
                </span>
              </button>
              <button
                className="btn icon-btn"
                aria-label="Basculer le thème"
                onClick={toggle}
              >
                {theme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
              </button>
              <MagneticButton
                className="hide-mobile"
                variant="primary"
                disabled={blocked}
                onClick={() => navTo("/ecritures/nouvelle")}
              >
                <Plus size={16} />
                Nouvelle écriture
              </MagneticButton>
            </div>
          </header>
          <main id="main-content" className="content" tabIndex={-1}>
            {contentBlocked && ["/balance-generale", "/grand-livre", "/journal-comptable"].includes(current?.to) &&
              <>
                <PageHeader titre={current.to === "/balance-generale" ? "Balance générale" : current.label} />
                <p className="print-only">Rapport indisponible : les données comptables ne sont pas prêtes ou doivent être vérifiées.</p>
              </>}
            {contentBlocked && !syncError && (
              <p className="muted" role="status" data-noprint>
                Chargement du registre comptable…
              </p>
            )}
            {!settingsPage && (syncError || data.reviewRequired) &&
              !data.chargement && !data.actualisation && !data.mutationEnCours && (
              <p className="muted" role="alert" data-noprint>
                {data.fraicheur === "uncertain" ? "Opération à vérifier." :
                  syncError || "Vérifiez le registre avant de continuer."}{" "}
                {blocked ? (
                  <button className="text-btn" onClick={() => void data.rafraichir().catch(() => {})}>
                    {data.reviewRequired ? "Recharger" : "Réessayer"}
                  </button>
                ) : (
                  <button className="text-btn" onClick={data.confirmerRevue}>J’ai vérifié les données actualisées et ma saisie</button>
                )}
              </p>
            )}
            <div style={contentBlocked ? { display: "none" } : undefined} inert={contentBlocked ? true : undefined}
              aria-hidden={contentBlocked}>
            <div className="print-heading">
              KONTA — {loc.pathname === "/balance-generale" ? "Balance générale" : current?.label}
              <p>
                {auth.utilisateur?.nomEntreprise || "Entreprise non renseignée"} · {periodLabel(periode)} · MAD (DH) · Document comptable
              </p>
              <p>Imprimé le <time data-print-time /></p>
            </div>
            <Outlet />
            </div>
          </main>
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Navigation mobile" data-noprint>
        {[nav[0], nav[3], nav[5], nav[7]].map(({ to, label, Icon }) => (
          <NavLink end={to === "/"} key={to} to={to}>
            <Icon size={20} />
            <span>{to === "/" ? "Accueil" : label}</span>
          </NavLink>
        ))}
        <button className={moreActive ? "active" : undefined} aria-current={moreActive ? "true" : undefined}
          onClick={() => setMore(true)}>
          <Ellipsis size={20} />
          <span>Plus</span>
        </button>
      </nav>
      <button
        className="mobile-fab"
        aria-label="Nouvelle écriture"
        disabled={blocked}
        onClick={() => navTo("/ecritures/nouvelle")}
      >
        <Plus />
      </button>
      {more && (
        <Dialog titre="Plus" fermer={() => setMore(false)}>
          <nav className="more-links">
            {[
              ...nav.filter(({ to }) =>
                [
                  "/comptes",
                  "/journaux",
                  "/journal-comptable",
                  "/balance-generale",
                ].includes(to),
              ),
              { to: "/parametres", label: "Paramètres", Icon: Settings },
            ].map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} onClick={() => setMore(false)}>
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
            <button
              className="more-logout"
              onClick={logout}
              disabled={loggingOut}
            >
              <LogOut size={18} />
              Déconnexion
            </button>
          </nav>
        </Dialog>
      )}
      {cmd && !paletteBlocked && <CommandPalette fermer={() => setCmd(false)} />}
    </>
  );
}
