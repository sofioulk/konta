import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { LoginNetwork } from "@/components/motion/LoginNetwork";
import { useAuth } from "@/context/AuthContext";
import { lireErreurFormulaire } from "@/services/errors";
import { ParticleFlight } from "@/components/motion/ParticleFlight";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Logo } from "@/components/brand/Logo";
const incorrectCredentials = "Adresse e-mail ou mot de passe incorrect.";
const incorrectConfirmation = "Les mots de passe ne correspondent pas.";
export function AuthPage({ inscription = false }) {
  const form = useRef(null);
  const focusValidation = useRef(false);
  const reduced = useReducedMotion();
  const [flight, setFlight] = useState(null);
  const [destination, setDestination] = useState(null);
  const [nom, setNom] = useState(""),
    [email, setEmail] = useState(""),
    [pwd, setPwd] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [show, setShow] = useState(false),
    [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState({}),
    [busy, setBusy] = useState(false),
    auth = useAuth(),
    nav = useNavigate(),
    loc = useLocation();
  const blocked = busy || auth.chargement || auth.deconnexionEnCours || auth.logoutUnconfirmed || auth.sessionChanged;
  const requested = loc.state?.from;
  const returnTo = requested?.pathname?.startsWith("/") &&
    !requested.pathname.startsWith("//") &&
    !["/connexion", "/inscription"].includes(requested.pathname)
    ? requested.pathname + (requested.search ?? "") : "/";
  useEffect(() => {
    if (!auth.chargement && auth.utilisateur && !busy && destination === null)
      nav(returnTo, { replace: true });
  }, [auth.chargement, auth.utilisateur, busy, destination, nav, returnTo]);
  useEffect(() => {
    if (destination === null) return;
    const timer = setTimeout(() => nav(destination), reduced ? 0 : 720);
    return () => clearTimeout(timer);
  }, [destination, nav, reduced]);
  useEffect(() => {
    if (focusValidation.current) {
      const target =
        form.current?.querySelector('[aria-invalid="true"]') ??
        form.current?.querySelector('[role="alert"]');
      target?.focus();
      focusValidation.current = false;
    }
  }, [fieldErrors, error]);
  const submit = async (e) => {
    e.preventDefault();
    if (blocked) return;
    setBusy(true);
    setError("");
    setFieldErrors({});
    focusValidation.current = false;
    try {
      if (inscription) {
        const validation = {};
        // Laravel's string min/max rules count Unicode code points, not UTF-16 units.
        const length = [...pwd].length;
        if (length < 15)
          validation.pwd = "Le mot de passe doit contenir au moins 15 caractères.";
        else if (length > 128)
          validation.pwd = "Le mot de passe ne doit pas dépasser 128 caractères.";
        if (pwd !== confirmation) validation.confirmation = incorrectConfirmation;
        if (Object.keys(validation).length) {
          setFieldErrors(validation);
          focusValidation.current = true;
          return;
        }
        await auth.inscription(nom, email, pwd, confirmation);
      }
      else await auth.connexion(email, pwd);
      if (form.current && !reduced)
        setFlight(form.current.getBoundingClientRect());
      setDestination(returnTo);
    } catch (e) {
      const result = lireErreurFormulaire(e, {
        name: "nom",
        password: "pwd",
        passwordConfirmation: "confirmation",
      });
      if (inscription && result.champs.pwd === incorrectConfirmation) {
        result.champs.confirmation = result.champs.pwd;
        delete result.champs.pwd;
      }
      let message = result.message;
      if (Object.keys(result.champs).length) {
        message = Object.entries(result.champs)
          .filter(([field]) => !["nom", "email", "pwd", "confirmation"].includes(field))
          .map(([, text]) => text).join(" ");
      } else if (!inscription && e.statut === 422) {
        message = incorrectCredentials;
      } else if (e.statut === 429) {
        message = "Trop de tentatives. Réessayez dans un instant.";
      } else if (e.statut == null || e.statut >= 500) {
        message = "Impossible de joindre le serveur. Réessayez.";
      }
      setError(message);
      focusValidation.current = true;
      setFieldErrors(result.champs);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-layout">
      {flight && <ParticleFlight origin={flight} />}
      <section className="auth-story">
        <LoginNetwork />
        <Logo />
        <div className="auth-copy">
          <span>Comptabilité PME · Maroc</span>
          <h1>Chaque écriture fait circuler la lumière entre vos comptes.</h1>
          <p>
            Plan comptable inspiré du CGNC, montants en dirhams. Journaux, grand
            livre, balance et TVA calculés en temps réel.
          </p>
        </div>
      </section>
      <section className="auth-panel">
        <form
          ref={form}
          className={
            "auth-card glass" + (inscription ? " auth-card--registration" : "") +
            (destination !== null ? " dissolving" : "")
          }
          onSubmit={submit}
        >
          <h2>{inscription ? "Créez votre espace KONTA" : "Bienvenue sur Konta"}</h2>
          <p className="muted">
            {inscription ? "Votre comptabilité commence ici." : "Connectez-vous à votre espace KONTA."}
          </p>
          <div className="segmented auth-tabs">
            <Link className={!inscription ? "selected" : ""} to="/connexion">
              Connexion
            </Link>
            <Link className={inscription ? "selected" : ""} to="/inscription">
              Inscription
            </Link>
          </div>
          <div className="auth-form">
            {inscription && (
              <label className="label">
                Nom complet
                <input
                  className="input"
                  aria-label="Nom complet"
                  autoComplete="name"
                  value={nom}
                  onChange={(e) => {
                    setNom(e.target.value);
                    setFieldErrors((errors) => ({ ...errors, nom: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.nom)}
                  aria-describedby={
                    fieldErrors.nom ? "auth-nom-error" : undefined
                  }
                  placeholder="Votre nom"
                  required
                  minLength={2}
                  maxLength={255}
                />
                {fieldErrors.nom && (
                  <small id="auth-nom-error" className="field-error">
                    {fieldErrors.nom}
                  </small>
                )}
              </label>
            )}
            <label className="label">
              Adresse e-mail
              <input
                className="input"
                aria-label="Adresse e-mail"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((errors) => ({ ...errors, email: undefined }));
                  if (error === incorrectCredentials) setError("");
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "auth-email-error" : undefined
                }
                required
                maxLength={inscription ? 255 : undefined}
              />
              {fieldErrors.email && (
                <small id="auth-email-error" className="field-error">
                  {fieldErrors.email}
                </small>
              )}
            </label>
            <label className="label">
              Mot de passe
              <div className="password-field">
                <input
                  className="input"
                  aria-label="Mot de passe"
                  type={show ? "text" : "password"}
                  autoComplete={
                    inscription ? "new-password" : "current-password"
                  }
                  value={pwd}
                  onChange={(e) => {
                    setPwd(e.target.value);
                    setFieldErrors((errors) => ({ ...errors, pwd: undefined, confirmation: undefined }));
                    if (error === incorrectCredentials) setError("");
                  }}
                  aria-invalid={Boolean(fieldErrors.pwd)}
                  aria-describedby={
                    fieldErrors.pwd ? "auth-pwd-error" : undefined
                  }
                  required
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={
                    show
                      ? "Masquer le mot de passe"
                      : "Afficher le mot de passe"
                  }
                  onClick={() => setShow((v) => !v)}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {fieldErrors.pwd && (
                <small id="auth-pwd-error" className="field-error">
                  {fieldErrors.pwd}
                </small>
              )}
            </label>
            {inscription && (
              <label className="label">
                Confirmer le mot de passe
                <input
                  className="input"
                  aria-label="Confirmer le mot de passe"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => {
                    setConfirmation(e.target.value);
                    setFieldErrors((errors) => ({ ...errors, confirmation: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.confirmation)}
                  aria-describedby={fieldErrors.confirmation ? "auth-confirmation-error" : undefined}
                  required
                />
                {fieldErrors.confirmation && (
                  <small id="auth-confirmation-error" className="field-error">
                    {fieldErrors.confirmation}
                  </small>
                )}
              </label>
            )}
            {inscription && (
              <small className="muted">
                De 15 à 128 caractères. Privilégiez une phrase de passe et évitez les motifs répétés.
              </small>
            )}
            {(error || auth.erreur) && !auth.deconnexionEnCours && !auth.logoutUnconfirmed && (
              <div className="error" role="alert" tabIndex={-1}>
                {auth.erreur || error}
              </div>
            )}
            {(auth.erreur || auth.deconnexionEnCours) && (
              <button type="button" className="text-btn" onClick={auth.logoutUnconfirmed ? auth.reessayerDeconnexion : auth.reessayerSession}
                disabled={busy || auth.chargement || auth.deconnexionEnCours}>
                {auth.deconnexionEnCours ? "Déconnexion en cours…"
                  : auth.logoutUnconfirmed ? "Réessayer la déconnexion"
                    : auth.sessionChanged ? "Continuer avec le compte connecté"
                      : "Réessayer la connexion au serveur"}
              </button>
            )}
            <MagneticButton
              type="submit"
              variant="primary"
              disabled={blocked}
            >
              {busy
                ? inscription ? "Création…" : "Connexion…"
                : inscription
                  ? "Créer mon espace"
                  : "Se connecter"}
              <ArrowRight size={16} />
            </MagneticButton>
          </div>
        </form>
      </section>
    </div>
  );
}
