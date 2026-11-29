import { useState } from "react";
import { Moon, Sun, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { configuration, accountingService, modeDemo } from "@/services";
import { traduireErreur } from "@/services/errors";
export default function Parametres() {
  const { theme, toggle } = useTheme(),
    auth = useAuth(),
    d = useData(),
    [nom, setNom] = useState(auth.utilisateur?.nom ?? ""),
    [email, setEmail] = useState(auth.utilisateur?.email ?? ""),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await auth.modifierProfil(nom, email);
      setMsg("Profil enregistré.");
    } catch (e) {
      setError(traduireErreur(e).message);
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    setError("");
    try {
      await accountingService.reinitialiserDemo?.();
      await d.rafraichir();
      setMsg("Données de démonstration réinitialisées.");
    } catch (e) {
      setError(traduireErreur(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page">
      <PageHeader
        titre="Paramètres"
        description="Profil, apparence et référentiel"
      />
      {msg && (
        <p role="status" className="green">
          {msg}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="settings-grid">
        <form className="glass card" onSubmit={save}>
          <h2>Profil</h2>
          <label className="label">
            Nom
            <input
              className="input"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              required
            />
          </label>
          <label className="label">
            E-mail
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <Button type="submit" variant="primary" disabled={busy}>
            Enregistrer
          </Button>
        </form>
        <section className="glass card">
          <h2>Apparence</h2>
          <div className="segmented" role="radiogroup" aria-label="Thème">
            <button
              role="radio"
              aria-checked={theme === "dark"}
              className={theme === "dark" ? "selected" : ""}
              onClick={() => {
                if (theme !== "dark") toggle();
              }}
            >
              <Moon size={15} />
              Sombre
            </button>
            <button
              role="radio"
              aria-checked={theme === "light"}
              className={theme === "light" ? "selected" : ""}
              onClick={() => {
                if (theme !== "light") toggle();
              }}
            >
              <Sun size={15} />
              Clair
            </button>
          </div>
          <p className="muted">Le thème est conservé sur cet appareil.</p>
        </section>
        <section className="glass card">
          <h2>Comptabilité</h2>
          {[
            ["Entreprise", configuration.entreprise],
            ["Devise", "MAD — Dirham marocain (DH)"],
            ["Référentiel", "CGNC simplifié"],
          ].map(([l, v]) => (
            <div className="row-between" key={l}>
              <span className="muted">{l}</span>
              <span>{v}</span>
            </div>
          ))}
        </section>
        <section className="glass card">
          <h2>Application</h2>
          <p className="muted">
            {modeDemo
              ? "KONTA 1.0 · démonstration. Les données sont conservées en mémoire pour cette session."
              : "KONTA 1.0 · espace connecté."}
          </p>
          {modeDemo && (
            <Button disabled={busy} onClick={reset}>
              <RotateCcw size={15} />
              Réinitialiser les données de démo
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
