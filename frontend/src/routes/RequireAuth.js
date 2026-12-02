import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { DataProvider, useData } from "@/context/DataContext";
import { StateView } from "@/components/ui/StateView";
export function RequireAuth() {
  const { utilisateur, chargement } = useAuth(),
    loc = useLocation();
  if (chargement) return <div className="empty">Chargement…</div>;
  return utilisateur ? (
    <DataProvider>
      <AuthenticatedData />
    </DataProvider>
  ) : (
    <Navigate to="/connexion" replace state={{ from: loc }} />
  );
}
function AuthenticatedData() {
  const data = useData();
  return (
    <>
      {data.erreurActualisation && (
        <div className="error" role="alert">
          {data.erreurActualisation}{" "}
          <button
            className="btn"
            onClick={() => void data.rafraichir().catch(() => {})}
          >
            Réessayer
          </button>
        </div>
      )}
      {data.actualisation && (
        <span className="sr-only" role="status">
          Actualisation des données…
        </span>
      )}
      <StateView
        chargement={data.chargement}
        erreur={data.erreur}
        reessayer={() => void data.rafraichir().catch(() => {})}
      >
        <Outlet />
      </StateView>
    </>
  );
}
