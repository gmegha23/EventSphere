import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { dashboardForRole } from "../../services/navigation";
import type { AuthUser } from "../../services/authService";

export function OrganizerRouteGuard({ children }: { children: ReactNode }) {
  const { user, loading, refreshUser } = useAuth();
  const location = useLocation();
  const userId = user?.id;
  const userRole = user?.role;
  const [verifiedUser, setVerifiedUser] = useState<AuthUser | null>(null);
  const [checkedPath, setCheckedPath] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (loading || !userId || userRole !== "ORGANIZER") return;
    let active = true;
    setChecking(true);
    setError("");
    setVerifiedUser(null);
    setCheckedPath(null);
    refreshUser().then((latest) => {
      if (active) {
        setVerifiedUser(latest);
        setCheckedPath(location.pathname);
      }
    }).catch(() => {
      if (active) {
        setError("We couldn’t verify your organizer approval status. Check your connection and retry.");
        setCheckedPath(location.pathname);
      }
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [loading, location.pathname, refreshUser, retry, userId, userRole]);

  if (loading) return <div role="status" className="p-8 text-center">Loading your EventSphere account…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "ORGANIZER") return <Navigate to={dashboardForRole[user.role]} replace />;
  if (checking || checkedPath !== location.pathname) return <div role="status" className="p-8 text-center">Checking organizer approval status…</div>;
  if (error) return <main className="mx-auto max-w-xl p-8 text-center"><p role="alert" className="text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Retry</button></main>;

  const isStatusPage = location.pathname === "/organizer/dashboard" || location.pathname === "/organizer/profile" || location.pathname === "/organizer/submissions";
  if (verifiedUser?.role !== "ORGANIZER") return <Navigate to={dashboardForRole[verifiedUser?.role ?? user.role]} replace />;
  if (verifiedUser.organizerStatus !== "APPROVED" && !isStatusPage) return <Navigate to="/organizer/dashboard" replace />;
  return children;
}
