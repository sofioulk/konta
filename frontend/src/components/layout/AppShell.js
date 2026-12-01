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
import { configuration, modeDemo } from "@/services";
import { CommandPalette } from "@/components/command/CommandPalette";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { periodLabel } from "@/utils/dates";
import { traduireErreur } from "@/services/errors";
import { Logo } from "@/components/brand/Logo";
const nav = [
  ["/", "Tableau de bord", LayoutDashboard, "Pilotage"],
  ["/comptes", "Plan comptable", Library, "Référentiels"],
  ["/journaux", "Journaux", BookOpen, "Référentiels"],
  ["/ecritures", "Écritures", PenLine, "Saisie"],
  ["/journal-comptable", "Journal comptable", ScrollText, "États"],
  ["/grand-livre", "Grand livre", BookText, "États"],
  ["/balance-generale", "Balance", Scale, "États"],
  ["/tva", "TVA", Receipt, "Fiscalité"],
];
export function AppShell() {
  const { theme, toggle } = useTheme(),
    { periode, setPeriode } = usePeriod(),
    auth = useAuth(),
    [cmd, setCmd] = useState(false),
    [more, setMore] = useState(false),
    [logoutError, setLogoutError] = useState(""),
    [loggingOut, setLoggingOut] = useState(false),
    [collapsed, setCollapsed] = useState(() => innerWidth < 1100),
    navTo = useNavigate(),
    loc = useLocation(),
    current = nav.find(([to]) =>
      to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(to),
    );
  useEffect(() => {
    const open = () => setCmd(true),
      key = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          setCmd((v) => !v);
        }
      };
    addEventListener("keydown", key);
    addEventListener("konta-command", open);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("konta-command", open);
    };
  }, []);
  const initials = auth.utilisateur?.nom
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2);
  return (
    <>
      <div className={"shell " + (collapsed ? "collapsed" : "")}>
        <aside className="sidebar" data-noprint>
          <div className="sidebar-brand">
            <Logo compact={collapsed} />
            <button
              aria-label={
                collapsed
                  ? "Déplier la barre latérale"
                  : "Replier la barre latérale"
              }
              className="icon-btn"
              onClick={() => setCollapsed((v) => !v)}
            >
              <ChevronsLeft
                size={16}
                style={{ transform: collapsed ? "rotate(180deg)" : undefined }}
              />
            </button>
          </div>
          <div
            className="company"
            title="Une seule entreprise dans cette version"
          >
            <span className="company-icon">
              <Building2 size={16} />
            </span>
            <div className="side-label">
              <strong>{configuration.entreprise}</strong>
              <small className="muted">MAD · CGNC simplifié</small>
            </div>
            <Lock size={13} className="side-label muted" />
          </div>
          <nav className="nav" aria-label="Navigation principale">
            {nav.map(([to, label, Icon, group], i) => (
              <div key={to}>
                {(i === 0 || group !== nav[i - 1][3]) && (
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
            <NavLink className="settings-link" to="/parametres">
              <Settings size={18} />
              <span className="side-label">Paramètres</span>
            </NavLink>
            <div className="user-row">
              <span className="avatar">{initials}</span>
              <div className="side-label">
                <strong>{auth.utilisateur?.nom}</strong>
                <small>{auth.utilisateur?.email}</small>
              </div>
              <button
                className="icon-btn side-label"
                aria-label="Déconnexion"
                disabled={loggingOut}
                onClick={async () => {
                  setLoggingOut(true);
                  setLogoutError("");
                  try {
                    await auth.deconnexion();
                    navTo("/connexion");
                  } catch (error) {
                    setLogoutError(traduireErreur(error).message);
                  } finally {
                    setLoggingOut(false);
                  }
                }}
              >
                <LogOut size={16} />
              </button>
            </div>
            {modeDemo && (
              <span className="badge demo-badge">
                <i className="dot" />
                <span className="side-label">Mode démo</span>
              </span>
            )}
          </div>
        </aside>
        <div className="main">
          <header className="topbar" data-noprint>
            <Logo className="mobile-brand" />
            <nav className="breadcrumbs" aria-label="Fil d’Ariane">
              <span>{configuration.entreprise}</span>
              <ChevronRight size={14} />
              <span>{current?.[3] ?? "Compte"}</span>
              <ChevronRight size={14} />
              <strong>
                {loc.pathname.endsWith("nouvelle")
                  ? "Nouvelle écriture"
                  : loc.pathname.endsWith("modifier")
                    ? "Modifier l’écriture"
                    : loc.pathname === "/tva"
                      ? "TVA et déclarations"
                      : loc.pathname === "/balance-generale"
                        ? "Balance générale"
                        : (current?.[1] ?? "Paramètres")}
              </strong>
            </nav>
            <div className="top-actions">
              <label className="period-select">
                <Calendar size={15} />
                <select
                  aria-label="Période"
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                >
                  {Array.from(
                    { length: 12 },
                    (_, i) =>
                      periode.slice(0, 4) +
                      "-" +
                      String(i + 1).padStart(2, "0"),
                  ).map((p) => (
                    <option key={p} value={p}>
                      {periodLabel(p)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn search-trigger"
                aria-label="Rechercher (Ctrl K)"
                onClick={() => setCmd(true)}
              >
                <Search size={15} />
                <span className="hide-mobile">
                  Rechercher… <kbd>⌘K</kbd>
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
                onClick={() => navTo("/ecritures/nouvelle")}
              >
                <Plus size={16} />
                Nouvelle écriture
              </MagneticButton>
            </div>
          </header>
          <main className="content">
            {logoutError && (
              <div className="error" role="alert">
                {logoutError}
              </div>
            )}
            <div className="print-heading">
              KONTA — {current?.[1]}
              <p>
                {configuration.entreprise} · {periodLabel(periode)} · Document
                interne indicatif
              </p>
            </div>
            <Outlet />
          </main>
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Navigation mobile" data-noprint>
        {[nav[0], nav[3], nav[5], nav[7]].map(([to, label, Icon]) => (
          <NavLink end={to === "/"} key={to} to={to}>
            <Icon size={20} />
            <span>{to === "/" ? "Accueil" : label}</span>
          </NavLink>
        ))}
        <button onClick={() => setMore(true)}>
          <Ellipsis size={20} />
          <span>Plus</span>
        </button>
      </nav>
      <button
        className="mobile-fab"
        aria-label="Nouvelle écriture"
        onClick={() => navTo("/ecritures/nouvelle")}
      >
        <Plus />
      </button>
      {more && (
        <Dialog titre="Plus" fermer={() => setMore(false)}>
          <nav className="more-links">
            {[
              ...nav.filter(([p]) =>
                [
                  "/comptes",
                  "/journaux",
                  "/journal-comptable",
                  "/balance-generale",
                ].includes(p),
              ),
              ["/parametres", "Paramètres", Settings, "Compte"],
            ].map(([to, label, I]) => (
              <NavLink key={to} to={to} onClick={() => setMore(false)}>
                <I size={18} />
                {label}
              </NavLink>
            ))}
          </nav>
        </Dialog>
      )}
      {cmd && <CommandPalette fermer={() => setCmd(false)} />}
    </>
  );
}
