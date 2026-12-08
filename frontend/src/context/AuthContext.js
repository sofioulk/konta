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
export function AuthProvider({ children }) {
  const transition = useRef(false);
  const [logoutUnconfirmed, setLogoutUnconfirmed] = useState(false);
  const logoutPending = useRef(false);
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);

  const restaurer = useCallback(async () => {
    if (transition.current || logoutPending.current) return;
    const generation = advanceSessionGeneration();
    setChargement(true);
    setErreur(null);
    try {
      const user = await authService.utilisateur();
      if (generation === currentSessionGeneration()) {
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
    void restaurer();
    return () => { advanceSessionGeneration(); };
  }, [restaurer]);

  useEffect(() => onSessionExpired((error, generation) => {
    if (generation !== currentSessionGeneration()) return;
    advanceSessionGeneration();
    setExpectedOwnerId(null);
    setUtilisateur(null);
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
    if (logoutPending.current)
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

  const value = useMemo(() => ({
    utilisateur,
    chargement,
    erreur,
    logoutUnconfirmed,
    reessayerSession: restaurer,
    reessayerDeconnexion: async () => {
      if (!logoutPending.current || transition.current) return false;
      transition.current = true;
      try {
        await authService.deconnexion();
        logoutPending.current = false;
        setLogoutUnconfirmed(false);
        setErreur(null);
        return true;
      } catch (e) {
        if (traduireErreur(e).statut === 401) {
          logoutPending.current = false;
          setLogoutUnconfirmed(false);
          setErreur(null);
          return true;
        }
        return false;
      } finally {
        transition.current = false;
      }
    },
    modifierProfil: async (nom, nomEntreprise) => {
      const generation = currentSessionGeneration();
      const user = await authService.modifierProfil(nom, nomEntreprise);
      if (generation !== currentSessionGeneration())
        throw new ServiceError("La session a changé. Réessayez.", 409);
      if (user.id !== utilisateur?.id)
        throw new ServiceError("La session a changé. Réessayez.", 409);
      setUtilisateur(user);
      return user;
    },
    connexion: (email, password) =>
      authenticate(() => authService.connexion(email, password)),
    inscription: (nom, email, password, confirmation) =>
      authenticate(() => authService.inscription(nom, email, password, confirmation)),
    deconnexion: async () => {
      beginTransition();
      try {
        await authService.deconnexion();
        return true;
      } catch (e) {
        const error = traduireErreur(e);
        if (error.statut !== 401)
          logoutPending.current = true;
        if (error.statut !== 401)
          setLogoutUnconfirmed(true);
        if (error.statut !== 401)
          setErreur("Accès local fermé ; le serveur n’a pas confirmé la déconnexion.");
        return error.statut === 401;
      } finally {
        transition.current = false;
      }
    },
  }), [utilisateur, chargement, erreur, logoutUnconfirmed, restaurer]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
export const useAuth = () => {
  const v = useContext(C);
  if (!v) throw new Error("AuthProvider manquant");
  return v;
};
