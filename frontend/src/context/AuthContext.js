import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ServiceError, traduireErreur } from "@/services/errors";
import { authService } from "@/services";
import {
  advanceSessionGeneration,
  currentSessionGeneration,
  onSessionExpired,
  setExpectedOwnerId,
} from "@/services/api/httpClient";

const C = createContext(null);
const pendingLogoutKey = "konta-pending-logout";
const logoutUnconfirmedMessage = "Déconnexion non confirmée. L’accès à KONTA reste bloqué jusqu’à sa confirmation. Réessayez.";

function lireDeconnexionEnAttente() {
  if (typeof window === "undefined") return null;
  try {
    const ownerId = window.sessionStorage.getItem(pendingLogoutKey);
    return ownerId === null || /^[1-9][0-9]*$/.test(ownerId) ? ownerId : "";
  } catch {
    return ""; // Unknown storage state requires explicit session verification.
  }
}

function memoriserDeconnexion(ownerId) {
  try {
    if (ownerId === null) window.sessionStorage.removeItem(pendingLogoutKey);
    else window.sessionStorage.setItem(pendingLogoutKey, ownerId);
    return true;
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const transition = useRef(false);
  const profileRequest = useRef(null);
  const [profilEnCours, setProfilEnCours] = useState(false);
  const [initialLogout] = useState(lireDeconnexionEnAttente);
  const [logoutState, setLogoutState] = useState(
    initialLogout === null ? "idle" : initialLogout ? "unconfirmed" : "changed",
  );
  const logoutPending = useRef(initialLogout);
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(initialLogout === null);
  const [erreur, setErreur] = useState(initialLogout === null ? null
    : initialLogout ? logoutUnconfirmedMessage
      : "Le stockage de session est indisponible ou invalide. Confirmez le compte connecté avant de continuer.");

  const restaurer = useCallback(async (resoudreSession = false) => {
    if (transition.current || (logoutPending.current && !resoudreSession)) return;
    const generation = advanceSessionGeneration();
    setChargement(true);
    setErreur(null);
    try {
      const user = await authService.utilisateur();
      if (generation === currentSessionGeneration()) {
        if (resoudreSession) {
          memoriserDeconnexion(null);
          logoutPending.current = null;
        }
        setLogoutState("idle");
        setExpectedOwnerId(user?.id ?? null);
        setUtilisateur(user);
      }
    } catch (e) {
      if (generation === currentSessionGeneration())
        setErreur(traduireErreur(e).message);
    } finally {
      if (generation === currentSessionGeneration()) setChargement(false);
    }
  }, []);

  useEffect(() => {
    if (initialLogout === null) void restaurer();
    return () => { advanceSessionGeneration(); };
  }, [initialLogout, restaurer]);

  useEffect(() => onSessionExpired((error, generation) => {
    if (generation !== currentSessionGeneration()) return;
    advanceSessionGeneration();
    setExpectedOwnerId(null);
    setUtilisateur(null);
    setLogoutState(error.donnees?.code === "SESSION_CHANGED" ? "changed"
      : logoutPending.current ? "unconfirmed" : "idle");
    setChargement(false);
    setErreur(error.message);
  }), []);

  const beginTransition = () => {
    if (transition.current)
      throw new ServiceError("Une opération d’authentification est déjà en cours.", 409);
    transition.current = true;
    const generation = advanceSessionGeneration();
    setExpectedOwnerId(null);
    setUtilisateur(null);
    setChargement(false);
    setErreur(null);
    return generation;
  };

  const authenticate = async (request) => {
    if (logoutPending.current || logoutState === "changed")
      throw new ServiceError("Confirmez la déconnexion avant de vous reconnecter.", 409);
    const generation = beginTransition();
    try {
      const user = await request();
      if (generation !== currentSessionGeneration())
        throw new ServiceError("La session a changé. Réessayez.", 409);
      setUtilisateur(user);
      setExpectedOwnerId(user.id);
      return user;
    } finally {
      transition.current = false;
    }
  };

  const logout = async (ownerId, verifierSession = false) => {
    const generation = beginTransition();
    logoutPending.current = ownerId;
    const persisted = memoriserDeconnexion(ownerId);
    setLogoutState("pending");
    try {
      await authService.deconnexion(ownerId, { verifierSession });
    } catch (e) {
      if (generation !== currentSessionGeneration()) return false;
      const error = traduireErreur(e);
      if (error.statut !== 401) {
        if (error.donnees?.code === "SESSION_CHANGED") {
          setLogoutState("changed");
          setErreur(error.message);
        } else {
          setLogoutState("unconfirmed");
          setErreur(logoutUnconfirmedMessage + (persisted ? ""
            : " Impossible de sécuriser la déconnexion dans ce navigateur. Évitez de recharger la page et réessayez."));
        }
        return false;
      }
    } finally {
      transition.current = false;
    }
    if (generation !== currentSessionGeneration()) return false;
    memoriserDeconnexion(null);
    logoutPending.current = null;
    setLogoutState("idle");
    return true;
  };

  const renderGeneration = currentSessionGeneration();
  const value = useMemo(() => ({
    utilisateur,
    chargement,
    erreur,
    logoutUnconfirmed: logoutState === "unconfirmed",
    deconnexionEnCours: logoutState === "pending",
    sessionChanged: logoutState === "changed",
    profilEnCours: profilEnCours && profileRequest.current?.generation === renderGeneration,
    reessayerSession: () => restaurer(true),
    reessayerDeconnexion: () => {
      if (!logoutPending.current || transition.current) return Promise.resolve(false);
      return logout(logoutPending.current, true);
    },
    modifierProfil: async (nom, nomEntreprise) => {
      const generation = currentSessionGeneration();
      const ownerId = utilisateur?.id;
      if (!ownerId || generation !== renderGeneration || transition.current)
        throw new ServiceError("La session a changé. Réessayez.", 409);
      if (profileRequest.current?.generation === generation)
        throw new ServiceError("Une modification du profil est déjà en cours.", 409);
      const request = { generation, ownerId };
      profileRequest.current = request;
      setProfilEnCours(true);
      try {
        const user = await authService.modifierProfil(nom, nomEntreprise);
        if (generation !== currentSessionGeneration() || user.id !== ownerId)
          throw new ServiceError("La session a changé. Réessayez.", 409);
        setUtilisateur(user);
        return user;
      } finally {
        if (profileRequest.current === request) {
          profileRequest.current = null;
          setProfilEnCours(false);
        }
      }
    },
    connexion: (email, password) =>
      authenticate(() => authService.connexion(email, password)),
    inscription: (nom, email, password, confirmation) =>
      authenticate(() => authService.inscription(nom, email, password, confirmation)),
    // Evaluate the intended owner before logout clears local authentication.
    deconnexion: () => logout(utilisateur?.id),
  }), [utilisateur, chargement, erreur, logoutState, restaurer, profilEnCours, renderGeneration]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export const useAuth = () => {
  const v = useContext(C);
  if (!v) throw new Error("AuthProvider manquant");
  return v;
};
