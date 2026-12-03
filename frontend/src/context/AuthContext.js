import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { traduireErreur } from "@/services/errors";
import { authService } from "@/services";
import { onSessionExpired } from "@/services/api/httpClient";
const C = createContext(null);
export function AuthProvider({ children }) {
  const authVersion = useRef(0);
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  useEffect(
    () =>
      onSessionExpired((error) => {
        setUtilisateur(null);
        setErreur(error.message);
      }),
    [],
  );
  useEffect(() => {
    let active = true;
    const checkVersion = ++authVersion.current;
    authService
      .utilisateur()
      .then((user) => {
        if (active && checkVersion === authVersion.current)
          setUtilisateur(user);
      })
      .catch((e) => {
        if (active && checkVersion === authVersion.current)
          setErreur(traduireErreur(e).message);
      })
      .finally(() => {
        if (active && checkVersion === authVersion.current)
          setChargement(false);
      });
    return () => {
      active = false;
      authVersion.current++;
    };
  }, []);
  const value = useMemo(
    () => ({
      utilisateur,
      chargement,
      erreur,
      modifierProfil: async (nom, email) => {
        authVersion.current++;
        setUtilisateur(await authService.modifierProfil(nom, email));
      },
      connexion: async (e, p) => {
        authVersion.current++;
        setChargement(false);
        setUtilisateur(await authService.connexion(e, p));
        setErreur(null);
      },
      inscription: async (n, e, p) => {
        authVersion.current++;
        setChargement(false);
        setUtilisateur(await authService.inscription(n, e, p));
        setErreur(null);
      },
      deconnexion: async () => {
        authVersion.current++;
        try {
          await authService.deconnexion();
          setErreur(null);
        } catch (e) {
          const error = traduireErreur(e);
          setErreur(
            error.statut === 401
              ? null
              : "Déconnexion locale effectuée ; le serveur n’a pas confirmé la fin de session.",
          );
        } finally {
          setUtilisateur(null);
        }
      },
    }),
    [utilisateur, chargement, erreur],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}
export const useAuth = () => {
  const v = useContext(C);
  if (!v) throw new Error("AuthProvider manquant");
  return v;
};
