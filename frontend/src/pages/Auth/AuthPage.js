import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { LoginNetwork } from "@/components/motion/LoginNetwork";
import { useAuth } from "@/context/AuthContext";
import { traduireErreur } from "@/services/errors";
import { configuration, modeDemo } from "@/services";
import { ParticleFlight } from "@/components/motion/ParticleFlight";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Logo } from "@/components/brand/Logo";
export function AuthPage({ inscription = false }) {
  const form = useRef(null);
  const reduced = useReducedMotion();
  const [flight, setFlight] = useState(null);
  const [destination, setDestination] = useState(null);
  const [nom, setNom] = useState(""),
    [email, setEmail] = useState(
      inscription ? "" : configuration.identifiants.email,
    ),
    [pwd, setPwd] = useState(
      inscription ? "" : configuration.identifiants.motDePasse,
    ),
    [show, setShow] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    auth = useAuth(),
    nav = useNavigate(),
    loc = useLocation(),
    strength =
      Number(pwd.length >= 8) +
      Number(/[A-Z]/.test(pwd)) +
      Number(/\d/.test(pwd)) +
      Number(/[^A-Za-z0-9]/.test(pwd));
  useEffect(() => {
    if (destination === null) return;
    const timer = setTimeout(() => nav(destination), reduced ? 0 : 720);
    return () => clearTimeout(timer);
  }, [destination, nav, reduced]);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (inscription) await auth.inscription(nom, email, pwd);
      else await auth.connexion(email, pwd);
      if (form.current && !reduced)
        setFlight(form.current.getBoundingClientRect());
      setDestination(
        (loc.state?.from?.pathname ?? "/") + (loc.state?.from?.search ?? ""),
      );
    } catch (e) {
      setError(traduireErreur(e).message);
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
            "auth-card glass" + (destination !== null ? " dissolving" : "")
          }
          onSubmit={submit}
        >
          <h2>Bienvenue sur Konta</h2>
          <p className="muted">
            Connectez-vous à l’espace de {configuration.entreprise}.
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
                  autoComplete="name"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  placeholder="Votre nom"
                  required
                />
              </label>
            )}
            <label className="label">
              Adresse e-mail
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="label">
              Mot de passe
              <div className="password-field">
                <input
                  className="input"
                  type={show ? "text" : "password"}
                  autoComplete={
                    inscription ? "new-password" : "current-password"
                  }
                  value={pwd}
                  onChange={(e) => setPwd(e.target.value)}
                  required
                  minLength={6}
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
            </label>
            {inscription && (
              <div>
                <div className="strength">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={i < strength ? "filled" : ""} />
                  ))}
                </div>
                <small className="muted">
                  Robustesse :{" "}
                  {
                    ["Très faible", "Faible", "Moyen", "Bon", "Excellent"][
                      strength
                    ]
                  }
                </small>
              </div>
            )}
            {(error || auth.erreur) && (
              <div className="error" role="alert">
                {error || auth.erreur}
              </div>
            )}
            <MagneticButton type="submit" variant="primary" disabled={busy}>
              {busy
                ? "Connexion…"
                : inscription
                  ? "Créer mon espace"
                  : "Se connecter"}
              <ArrowRight size={16} />
            </MagneticButton>
            <div className="row-between">
              <button
                type="button"
                className="text-btn"
                onClick={() => setError("Disponible dans la version connectée")}
              >
                Mot de passe oublié ?
              </button>
              {modeDemo && (
                <small className="muted">Connexion de démonstration</small>
              )}
            </div>
          </div>
          {modeDemo && (
            <p className="auth-note">
              Prototype : aucune donnée n’est envoyée. Toute adresse valide et
              un mot de passe de 6 caractères minimum ouvrent la démo.
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
