import { useEffect, useRef, useState } from "react";
import { Moon, Sun, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { configuration, accountingService, modeDemo } from "@/services";
import { lireErreurFormulaire, traduireErreur } from "@/services/errors";
export default function Parametres() {
  const formRef = useRef(null);
  const errorRef = useRef(null);
  const focusValidation = useRef(false);
  const { theme, toggle } = useTheme(),
    auth = useAuth(),
    d = useData(),
    [nom, setNom] = useState(auth.utilisateur?.nom ?? ""),
    [email, setEmail] = useState(auth.utilisateur?.email ?? ""),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (focusValidation.current) {
      const target =
        formRef.current?.querySelector('[aria-invalid="true"]') ??
        errorRef.current;
      target?.focus();
      focusValidation.current = false;
    }
  }, [fieldErrors, error]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      await auth.modifierProfil(nom, email);
      setMsg("Profil enregistré.");
    } catch (e) {
      const result = lireErreurFormulaire(e, { name: "nom" });
      setError(result.message);
      focusValidation.current = true;
      setFieldErrors(result.champs);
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
        <p ref={errorRef} role="alert" className="error" tabIndex={-1}>
          {error}
        </p>
      )}
      <div className="settings-grid">
        <form ref={formRef} className="glass card" onSubmit={save}>
          <h2>Profil</h2>
          <label className="label">
            Nom
            <input
              className="input"
              aria-label="Nom"
              value={nom}
              onChange={(e) => {
                setNom(e.target.value);
                setFieldErrors((errors) => ({ ...errors, nom: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.nom)}
              aria-describedby={
                fieldErrors.nom ? "profile-name-error" : undefined
              }
              required
            />
            {fieldErrors.nom && (
              <small id="profile-name-error" className="field-error">
                {fieldErrors.nom}
              </small>
            )}
          </label>
          <label className="label">
            E-mail
            <input
              className="input"
              aria-label="E-mail"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((errors) => ({ ...errors, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? "profile-email-error" : undefined
              }
              required
            />
            {fieldErrors.email && (
              <small id="profile-email-error" className="field-error">
                {fieldErrors.email}
              </small>
            )}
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
