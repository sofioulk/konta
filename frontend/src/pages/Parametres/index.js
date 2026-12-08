import { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { lireErreurFormulaire } from "@/services/errors";
export default function Parametres() {
  const formRef = useRef(null);
  const errorRef = useRef(null);
  const focusValidation = useRef(false);
  const saving = useRef(false);
  const { theme, toggle } = useTheme(),
    auth = useAuth(),
    [nom, setNom] = useState(auth.utilisateur?.nom ?? ""),
    [nomEntreprise, setNomEntreprise] = useState(auth.utilisateur?.nomEntreprise ?? ""),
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
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setMsg("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      const updated = await auth.modifierProfil(nom, nomEntreprise.trim() || null);
      setNom(updated.nom);
      setNomEntreprise(updated.nomEntreprise ?? "");
      setMsg("Profil enregistré.");
    } catch (e) {
      const result = lireErreurFormulaire(e, { name: "nom" });
      setError(result.message);
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      saving.current = false;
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
              minLength={2}
              maxLength={255}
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
              value={auth.utilisateur?.email ?? ""}
              readOnly
            />
          </label>
          <label className="label">
            Entreprise (facultatif)
            <input
              className="input"
              aria-label="Entreprise"
              value={nomEntreprise}
              onChange={(e) => {
                setNomEntreprise(e.target.value);
                setFieldErrors((errors) => ({ ...errors, nomEntreprise: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.nomEntreprise)}
              aria-describedby={fieldErrors.nomEntreprise ? "profile-company-error" : undefined}
              maxLength={255}
            />
            {fieldErrors.nomEntreprise && (
              <small id="profile-company-error" className="field-error">
                {fieldErrors.nomEntreprise}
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
            ["Entreprise", auth.utilisateur?.nomEntreprise || "Mon entreprise"],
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
          <p className="muted">KONTA 1.0 · espace connecté.</p>
        </section>
      </div>
    </div>
  );
}
