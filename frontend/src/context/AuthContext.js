import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { traduireErreur } from "@/services/errors";
import { authService } from "@/services";
const C = createContext(null);
export function AuthProvider({ children }) {
  const [utilisateur, setUtilisateur] = useState(null),
    [chargement, setChargement] = useState(true),
    [erreur, setErreur] = useState(null);
  useEffect(() => {
    let active = true;
    authService
      .utilisateur()
      .then((user) => {
        if (active) setUtilisateur(user);
      })
      .catch((e) => {
        if (active) setErreur(traduireErreur(e).message);
      })
      .finally(() => {
        if (active) setChargement(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const value = useMemo(
    () => ({
      utilisateur,
      chargement,
      erreur,
      modifierProfil: async (nom, email) =>
        setUtilisateur(await authService.modifierProfil(nom, email)),
      connexion: async (e, p) => {
        setUtilisateur(await authService.connexion(e, p));
        setErreur(null);
      },
      inscription: async (n, e, p) => {
        setUtilisateur(await authService.inscription(n, e, p));
        setErreur(null);
      },
      deconnexion: async () => {
        await authService.deconnexion();
        setUtilisateur(null);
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
