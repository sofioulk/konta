import { lazy, Suspense } from "react";
import { createBrowserRouter, Link } from "react-router-dom";
import { RequireAuth } from "./RequireAuth";
import { AppShell } from "@/components/layout/AppShell";
import { StateView } from "@/components/ui/StateView";
const AuthPage = lazy(() =>
  import("@/pages/Auth/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Comptes = lazy(() => import("@/pages/Comptes"));
const Journaux = lazy(() => import("@/pages/Journaux"));
const Liste = lazy(() => import("@/pages/Ecritures/Liste"));
const Formulaire = lazy(() => import("@/pages/Ecritures/Formulaire"));
const Journal = lazy(() => import("@/pages/JournalComptable"));
const GrandLivre = lazy(() => import("@/pages/GrandLivre"));
const Balance = lazy(() => import("@/pages/Balance"));
const TVA = lazy(() => import("@/pages/TVA"));
const Parametres = lazy(() => import("@/pages/Parametres"));
const S = ({ children }) => (
  <Suspense fallback={<StateView chargement />}>
    {children}
  </Suspense>
);
function RouteError() {
  return (
    <div className="glass card empty" role="alert">
      <h1>Impossible d’afficher cet écran</h1>
      <p>Réessayez ou revenez à l’accueil.</p>
      <button className="btn" onClick={() => window.location.reload()}>
        Réessayer
      </button>{" "}
      <Link className="btn" to="/">
        Accueil
      </Link>
    </div>
  );
}
export const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <div className="empty">
        <h1>Page introuvable</h1>
        <p>Cette adresse ne correspond à aucun écran.</p>
        <Link className="btn" to="/">
          Revenir à l’accueil
        </Link>
      </div>
    ),
  },
  {
    path: "/connexion",
    errorElement: <RouteError />,
    element: (
      <S>
        <AuthPage key="connexion" />
      </S>
    ),
  },
  {
    path: "/inscription",
    errorElement: <RouteError />,
    element: (
      <S>
        <AuthPage key="inscription" inscription />
      </S>
    ),
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            index: true,
            element: (
              <S>
                <Dashboard />
              </S>
            ),
          },
          {
            path: "comptes",
            element: (
              <S>
                <Comptes />
              </S>
            ),
          },
          {
            path: "journaux",
            element: (
              <S>
                <Journaux />
              </S>
            ),
          },
          {
            path: "ecritures",
            element: (
              <S>
                <Liste />
              </S>
            ),
          },
          {
            path: "ecritures/nouvelle",
            element: (
              <S>
                <Formulaire />
              </S>
            ),
          },
          {
            path: "ecritures/:id/modifier",
            element: (
              <S>
                <Formulaire />
              </S>
            ),
          },
          {
            path: "ecritures/:id/contrepasser",
            element: (
              <S>
                <Formulaire reverse />
              </S>
            ),
          },
          {
            path: "journal-comptable",
            element: (
              <S>
                <Journal />
              </S>
            ),
          },
          {
            path: "grand-livre",
            element: (
              <S>
                <GrandLivre />
              </S>
            ),
          },
          {
            path: "balance-generale",
            element: (
              <S>
                <Balance />
              </S>
            ),
          },
          {
            path: "tva",
            element: (
              <S>
                <TVA />
              </S>
            ),
          },
          {
            path: "parametres",
            element: (
              <S>
                <Parametres />
              </S>
            ),
          },
        ],
      },
    ],
  },
]);
