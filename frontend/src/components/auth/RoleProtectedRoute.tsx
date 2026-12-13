import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import type { UserRole } from "../../services/authService";

const routeForRole: Record<UserRole, string> = { CUSTOMER: "/customer/dashboard", ORGANIZER: "/organizer/dashboard", ADMIN: "/admin/dashboard" };
export function RoleProtectedRoute({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div role="status" className="p-8 text-center">Loading your EventSphere account…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={routeForRole[user.role]} replace />;
  return children;
}