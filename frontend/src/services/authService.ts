import axios from "axios";

export type UserRole = "CUSTOMER" | "ORGANIZER" | "ADMIN";
export interface AuthUser { id: string; name: string; email: string; role: UserRole; organizerStatus?: "PENDING" | "APPROVED" | "REJECTED"; rejectionReason?: string; }
export interface Credentials { email: string; password: string; }
export interface Registration extends Credentials { name: string; confirmPassword: string; }
export interface OrganizerRegistration extends Registration { organizationName: string; bio?: string; website?: string; }
export interface AuthResponse { user: AuthUser; accessToken: string; csrfToken: string; }
export interface CustomerProfile { id: string; name: string; email: string; role: "CUSTOMER"; registeredAt: string; }
export interface AdminProfile { id: string; name: string; email: string; role: "ADMIN"; registeredAt: string; }

export const api = axios.create({ baseURL: "/api", withCredentials: true, headers: { "Content-Type": "application/json" } });
let accessToken: string | null = null;
let csrfToken: string | null = null;

export function setAccessToken(token: string | null): void { accessToken = token; }
export function currentAccessToken(): string | null { return accessToken; }
export function clearAuthTokens(): void { accessToken = null; csrfToken = null; }

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

export function csrfRequestHeaders(): { "X-CSRF-Token"?: string } {
  const prefix = "eventsphere_csrf=";
  const value = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  const token = csrfToken ?? (value ? decodeURIComponent(value.slice(prefix.length)) : null);
  return token ? { "X-CSRF-Token": token } : {};
}

function readAuthResponse(data: AuthResponse): AuthResponse {
  setAccessToken(data.accessToken);
  csrfToken = data.csrfToken;
  return data;
}

export const authService = {
  async register(input: Registration): Promise<AuthResponse> { return readAuthResponse((await api.post<AuthResponse>("/auth/register", input)).data); },
  async registerOrganizer(input: OrganizerRegistration): Promise<AuthResponse> { return readAuthResponse((await api.post<AuthResponse>("/auth/organizer/register", input)).data); },
  async login(input: Credentials): Promise<AuthResponse> { return readAuthResponse((await api.post<AuthResponse>("/auth/login", input)).data); },
  async refresh(): Promise<AuthResponse> { return readAuthResponse((await api.post<AuthResponse>("/auth/refresh", {}, { headers: csrfRequestHeaders() })).data); },
  async logout(): Promise<void> { try { await api.post("/auth/logout", {}, { headers: csrfRequestHeaders() }); } finally { clearAuthTokens(); } },
  async me(): Promise<AuthUser> { return (await api.get<{ user: AuthUser }>("/auth/me")).data.user; },
  async customerProfile(): Promise<CustomerProfile> { return (await api.get<{ profile: CustomerProfile }>("/customer/profile")).data.profile; },
  async updateCustomerProfile(name: string): Promise<CustomerProfile> { return (await api.patch<{ profile: CustomerProfile }>("/customer/profile", { name }, { headers: csrfRequestHeaders() })).data.profile; },
  async changeCustomerPassword(input: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<AuthResponse> {
    return readAuthResponse((await api.patch<AuthResponse>("/customer/profile/password", input, { headers: csrfRequestHeaders() })).data);
  },
  async adminProfile(): Promise<AdminProfile> { return (await api.get<{ profile: AdminProfile }>("/admin/profile")).data.profile; },
  async updateAdminProfile(name: string): Promise<AdminProfile> { return (await api.patch<{ profile: AdminProfile }>("/admin/profile", { name }, { headers: csrfRequestHeaders() })).data.profile; },
  async changeAdminPassword(input: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<AuthResponse> {
    return readAuthResponse((await api.patch<AuthResponse>("/admin/profile/password", input, { headers: csrfRequestHeaders() })).data);
  },
  async forgotPassword(email: string): Promise<string> { return (await api.post<{ message: string }>("/auth/forgot-password", { email })).data.message; },
  async resetPassword(token: string, password: string, confirmPassword: string): Promise<string> { return (await api.post<{ message: string }>("/auth/reset-password", { token, password, confirmPassword })).data.message; },
};

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { error?: unknown; details?: Array<{ path?: string; message?: string }>; retryAt?: unknown; retryAfterSeconds?: unknown } | undefined;
    if (error.response?.status === 429 && typeof body?.error === "string") {
      const retryAt = typeof body.retryAt === "string" ? new Date(body.retryAt) : null;
      if (retryAt && Number.isFinite(retryAt.getTime())) {
        return `Too many login attempts. Please try again at ${retryAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`;
      }
      const retryAfter = typeof body.retryAfterSeconds === "number"
        ? body.retryAfterSeconds
        : Number(error.response.headers?.["retry-after"]);
      if (Number.isFinite(retryAfter) && retryAfter > 0) {
        return `Too many login attempts. Please try again in ${Math.ceil(retryAfter / 60)} minute${Math.ceil(retryAfter / 60) === 1 ? "" : "s"}.`;
      }
    }
    if (typeof body?.error === "string") {
      const details = body.details?.map((detail) => detail.message).filter((message): message is string => Boolean(message));
      return details?.length ? `${body.error}: ${details.join("; ")}` : body.error;
    }
    if (error.response) return `The API returned HTTP ${error.response.status}. Please try again.`;
    if (error.code === "ERR_NETWORK") return "Cannot reach the EventSphere API. Check the backend server and try again.";
  }
  return error instanceof Error ? error.message : "The request could not be completed. Please try again.";
}
let refreshing: Promise<AuthResponse> | null = null;
api.interceptors.response.use((response) => response, async (error: unknown) => {
  if (!axios.isAxiosError(error) || error.response?.status !== 401 || !accessToken) return Promise.reject(error);
  const config = error.config;
  if (!config || config.url?.startsWith("/auth/") || (config as typeof config & { retried?: boolean }).retried) return Promise.reject(error);
  (config as typeof config & { retried?: boolean }).retried = true;
  try {
    refreshing ??= authService.refresh().finally(() => { refreshing = null; });
    const session = await refreshing;
    config.headers.Authorization = `Bearer ${session.accessToken}`;
    return api(config);
  } catch {
    clearAuthTokens();
    if (typeof window !== "undefined") window.dispatchEvent(new Event("eventsphere:auth-invalid"));
    return Promise.reject(error);
  }
});
