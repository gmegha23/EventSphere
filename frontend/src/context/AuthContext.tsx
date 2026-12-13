import { createContext, useCallback, useEffect, useMemo, useState, useContext, type ReactNode } from "react";
import { authService, clearAuthTokens, type AuthResponse, type AuthUser, type Credentials, type OrganizerRegistration, type Registration } from "../services/authService";

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login(credentials: Credentials): Promise<void>;
  register(input: Registration): Promise<void>;
  registerOrganizer(input: OrganizerRegistration): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
  refreshUser(): Promise<AuthUser>;
  acceptSession(session: AuthResponse): void;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const accept = useCallback((result: AuthResponse) => { setUser(result.user); setToken(result.accessToken); }, []);
  const refresh = useCallback(async () => { accept(await authService.refresh()); }, [accept]);
  const refreshUser = useCallback(async () => {
    const latestUser = await authService.me();
    setUser(latestUser);
    return latestUser;
  }, []);

  useEffect(() => {
    let active = true;
    const invalidate = () => { setUser(null); setToken(null); clearAuthTokens(); setLoading(false); };
    window.addEventListener("eventsphere:auth-invalid", invalidate);
    authService.refresh().then((result) => { if (active) accept(result); }).catch(() => { if (active) { setUser(null); setToken(null); clearAuthTokens(); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; window.removeEventListener("eventsphere:auth-invalid", invalidate); };
  }, [accept]);

  const value = useMemo<AuthContextValue>(() => ({
    user, accessToken, loading, acceptSession: accept,
    async login(credentials) { accept(await authService.login(credentials)); },
    async register(input) { accept(await authService.register(input)); },
    async registerOrganizer(input) { accept(await authService.registerOrganizer(input)); },
    async logout() { try { await authService.logout(); } finally { setUser(null); setToken(null); clearAuthTokens(); } },
    refresh,
    refreshUser,
  }), [user, accessToken, loading, accept, refresh, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuthContext must be used inside AuthProvider");
  return value;
}
