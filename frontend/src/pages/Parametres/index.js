import { useEffect, useRef, useState } from "react";
import { Lock, Moon, Sun } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { lireErreurFormulaire } from "@/services/errors";
import { currentSessionGeneration } from "@/services/api/httpClient";
import "./settings.css";
export default function Parametres() {
  const auth = useAuth();
  const generation = currentSessionGeneration();
  return <ProfileSettings key={`${auth.utilisateur?.id}:${generation}`} auth={auth} generation={generation} />;
}
function ProfileSettings({ auth, generation }) {
  const formRef = useRef(null);
  const errorRef = useRef(null);
  const focusValidation = useRef(false);
  const saving = useRef(false);
  const mounted = useRef(true);
  const active = () =>
    mounted.current && generation === currentSessionGeneration();
  const { theme, toggle } = useTheme(),
    [nom, setNom] = useState(auth.utilisateur?.nom ?? ""),
    [nomEntreprise, setNomEntreprise] = useState(
      auth.utilisateur?.nomEntreprise ?? "",
    ),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState({}),
    [busy, setBusy] = useState(false);
  const locked = busy || auth.profilEnCours;
  const previousProfile = useRef(auth.utilisateur);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const previous = previousProfile.current;
    const current = auth.utilisateur;
    // Synchronize untouched fields without replacing a locally edited value.
    setNom((value) =>
      value === (previous?.nom ?? "") ? (current?.nom ?? "") : value,
    );
    setNomEntreprise((value) =>
      value === (previous?.nomEntreprise ?? "")
        ? (current?.nomEntreprise ?? "")
        : value,
    );
    previousProfile.current = current;
  }, [auth.utilisateur]);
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
    if (!active() || saving.current || locked) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setMsg("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      const updated = await auth.modifierProfil(
        nom,
        nomEntreprise.trim() || null,
      );
      if (!active()) return;
      setNom((value) => (value === nom ? updated.nom : value));
      setNomEntreprise((value) =>
        value === nomEntreprise ? (updated.nomEntreprise ?? "") : value,
      );
      setMsg("Profil enregistré.");
    } catch (e) {
      if (!active()) return;
      const result = lireErreurFormulaire(e, { name: "nom" });
      setError(
        Object.keys(result.champs).length
          ? Object.entries(result.champs)
              .filter(([field]) => !["nom", "nomEntreprise"].includes(field))
              .map(([, message]) => message)
              .join(" ")
          : result.message,
      );
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      saving.current = false;
      if (active()) setBusy(false);
    }
  };
  return (
    <div className="page settings-page">
      <PageHeader
        titre="Paramètres"
        description="Profil, apparence et informations comptables"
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
        <form
          ref={formRef}
          className="glass card settings-profile"
          aria-labelledby="profile-heading"
          onSubmit={save}
        >
          <h2 id="profile-heading">Profil</h2>
          <div className="profile-fields">
            <label className="label">
              Nom complet
              <input
                className="input"
                aria-label="Nom complet"
                autoComplete="name"
                value={nom}
                disabled={locked}
                onChange={(e) => {
                  setNom(e.target.value);
                  setMsg("");
                  setFieldErrors((errors) => ({ ...errors, nom: undefined }));
                }}
                aria-invalid={Boolean(fieldErrors.nom)}
                aria-describedby={
                  fieldErrors.nom
                    ? "profile-name-help profile-name-error"
                    : "profile-name-help"
                }
                required
              />
              <small id="profile-name-help" className="sr-only">
                De 2 à 255 caractères.
              </small>
              {fieldErrors.nom && (
                <small id="profile-name-error" className="field-error">
                  {fieldErrors.nom}
                </small>
              )}
            </label>
            <label className="label">
              Nom de l’entreprise (facultatif)
              <input
                className="input"
                aria-label="Nom de l’entreprise"
                autoComplete="organization"
                value={nomEntreprise}
                disabled={locked}
                onChange={(e) => {
                  setNomEntreprise(e.target.value);
                  setMsg("");
                  setFieldErrors((errors) => ({
                    ...errors,
                    nomEntreprise: undefined,
                  }));
                }}
                aria-invalid={Boolean(fieldErrors.nomEntreprise)}
                aria-describedby={
                  fieldErrors.nomEntreprise
                    ? "profile-company-help profile-company-error"
                    : "profile-company-help"
                }
              />
              <small id="profile-company-help" className="sr-only">
                255 caractères maximum.
              </small>
              {fieldErrors.nomEntreprise && (
                <small id="profile-company-error" className="field-error">
                  {fieldErrors.nomEntreprise}
                </small>
              )}
            </label>
          </div>
          <label className="label profile-email">
            <span className="profile-email-label">
              Adresse e-mail
              <span className="profile-readonly">
                <Lock size={12} aria-hidden="true" />
                Lecture seule
              </span>
            </span>
            <input
              className="input profile-email-value"
              aria-label="Adresse e-mail"
              autoComplete="email"
              type="email"
              value={auth.utilisateur?.email ?? ""}
              aria-describedby="profile-email-help"
              readOnly
            />
            <small id="profile-email-help" className="sr-only">
              L’adresse e-mail ne peut pas être modifiée ici.
            </small>
          </label>
          <footer className="profile-actions">
            <Button type="submit" variant="primary" disabled={locked}>
              {locked ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </footer>
        </form>
        <div className="settings-side">
          <section
            className="glass card settings-appearance"
            aria-labelledby="appearance-heading"
          >
            <h2 id="appearance-heading">Apparence</h2>
            <div
              className="segmented"
              role="radiogroup"
              aria-label="Thème"
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const radios = [
                  ...event.currentTarget.querySelectorAll('[role="radio"]'),
                ];
                const index = radios.indexOf(document.activeElement);
                const direction =
                  event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
                const next =
                  radios[(index + direction + radios.length) % radios.length];
                next.focus();
                next.click();
              }}
            >
              <button
                type="button"
                role="radio"
                aria-checked={theme === "dark"}
                tabIndex={theme === "dark" ? 0 : -1}
                className={theme === "dark" ? "selected" : ""}
                onClick={() => {
                  if (theme !== "dark") toggle();
                }}
              >
                <Moon size={15} aria-hidden="true" />
                Sombre
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === "light"}
                tabIndex={theme === "light" ? 0 : -1}
                className={theme === "light" ? "selected" : ""}
                onClick={() => {
                  if (theme !== "light") toggle();
                }}
              >
                <Sun size={15} aria-hidden="true" />
                Clair
              </button>
            </div>
            <p className="muted">Le thème est conservé sur cet appareil.</p>
          </section>
          <section
            className="glass card settings-reference"
            aria-labelledby="reference-heading"
          >
            <h2 id="reference-heading">Référentiel comptable</h2>
            <dl className="settings-reference-list">
              {[
                ["Devise", "MAD — Dirham marocain (DH)"],
                ["Plan comptable", "Inspiré du CGNC"],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt>{l}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
