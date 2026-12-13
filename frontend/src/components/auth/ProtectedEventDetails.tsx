import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { loginPathFor } from "../../services/navigation";
import CustomerEventDetailsPage from "../../pages/events/CustomerEventDetailsPage";

export default function ProtectedEventDetails() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div role="status" className="p-8 text-center">Loading your EventSphere account…</div>;
  if (!user) return <Navigate to={loginPathFor(`${location.pathname}${location.search}`)} replace />;
  return <CustomerEventDetailsPage />;
}
