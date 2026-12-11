import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { DataProvider } from "@/context/DataContext";
import { StateView } from "@/components/ui/StateView";
export function RequireAuth() {
  const { utilisateur, chargement } = useAuth(),
    loc = useLocation();
  if (chargement) return <StateView chargement />;
  return utilisateur ? (
    <DataProvider>
      <Outlet />
    </DataProvider>
  ) : (
    <Navigate to="/connexion" replace state={{ from: loc }} />
  );
}
