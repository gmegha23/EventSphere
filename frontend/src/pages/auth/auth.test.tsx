import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import Login from "./Login";
import Register from "./Register";
import { useAuthContext as useAuth } from "../../context/AuthContext";
import { ProtectedRoute } from "../../components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "../../components/auth/RoleProtectedRoute";
import { Dashboard } from "../../App";

vi.mock("../../context/AuthContext", () => ({ useAuthContext: vi.fn() }));
const mockedUseAuth = vi.mocked(useAuth);

function mount(element: ReactNode) { return render(<MemoryRouter initialEntries={["/private"]}><Routes><Route path="/private" element={element} /><Route path="/login" element={<h1>Sign in</h1>} /><Route path="/register" element={<h1>Customer registration</h1>} /><Route path="/organizer/register" element={<h1>Organizer registration</h1>} /><Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} /><Route path="/organizer/dashboard" element={<h1>Organizer dashboard</h1>} /><Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} /></Routes></MemoryRouter>); }

describe("authentication forms and route guards", () => {
  beforeEach(() => {
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: null, login: vi.fn(), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
  });

  it("validates login inputs and calls the auth service", async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: null, login, register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<Login />);
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "person@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "correct-horse-battery" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: "person@example.com", password: "correct-horse-battery" }));
  });

  it("shows the API's invalid-credentials message instead of a generic error", async () => {
    const login = vi.fn().mockRejectedValue({ isAxiosError: true, response: { status: 401, data: { error: "Invalid email or password" } } });
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: null, login, register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<Login />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "person@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "incorrect-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("shows the retry time when the API rate-limits login", async () => {
    const retryAt = new Date(Date.now() + 5 * 60_000).toISOString();
    const login = vi.fn().mockRejectedValue({ isAxiosError: true, response: { status: 429, data: { error: "Too many login attempts. Please try again later.", retryAt } } });
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: null, login, register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<Login />);
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "person@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "incorrect-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many login attempts\. please try again at/i);
  });

  it("validates registration confirmation before submitting", async () => {
    const register = vi.fn();
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: null, login: vi.fn(), register, logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<Register />);
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "New Customer" } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "person@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "correct-horse-battery" } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: "different-password" } });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByText(/passwords must match/i)).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated users to login", () => {
    mockedUseAuth.mockReturnValue({ user: null, loading: false, accessToken: "stale-token", login: vi.fn(), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<ProtectedRoute><div>Private account</div></ProtectedRoute>);
    expect(screen.queryByText("Private account")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });

  it.each(["/admin/dashboard", "/organizer/dashboard", "/customer/dashboard"])("does not render protected destination %s for an unauthenticated visitor", (path) => {
    render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/dashboard" element={<ProtectedRoute><h1>Admin area</h1></ProtectedRoute>} /><Route path="/organizer/dashboard" element={<ProtectedRoute><h1>Organizer area</h1></ProtectedRoute>} /><Route path="/customer/dashboard" element={<ProtectedRoute><h1>Customer area</h1></ProtectedRoute>} /><Route path="/login" element={<h1>Sign in</h1>} /></Routes></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText(/area$/)).not.toBeInTheDocument();
  });

  it("redirects a user whose role is outside an allowlist to their own dashboard", () => {
    mockedUseAuth.mockReturnValue({ user: { id: "u1", name: "Customer", email: "c@example.com", role: "CUSTOMER" }, loading: false, accessToken: "token", login: vi.fn(), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<RoleProtectedRoute roles={["ADMIN"]}><div>Admin area</div></RoleProtectedRoute>);
    expect(screen.getByRole("heading", { name: "Customer dashboard" })).toBeInTheDocument();
  });

  it.each([
    { current: "CUSTOMER", blocked: "ADMIN", destination: "Customer dashboard" },
    { current: "CUSTOMER", blocked: "ORGANIZER", destination: "Customer dashboard" },
    { current: "ORGANIZER", blocked: "ADMIN", destination: "Organizer dashboard" },
    { current: "ORGANIZER", blocked: "CUSTOMER", destination: "Organizer dashboard" },
    { current: "ADMIN", blocked: "CUSTOMER", destination: "Admin dashboard" },
    { current: "ADMIN", blocked: "ORGANIZER", destination: "Admin dashboard" },
  ] as const)("keeps $current out of the $blocked dashboard", ({ current, blocked, destination }) => {
    mockedUseAuth.mockReturnValue({ user: { id: "u1", name: "User", email: "user@example.com", role: current, organizerStatus: current === "ORGANIZER" ? "PENDING" : undefined }, loading: false, accessToken: "verified-token", login: vi.fn(), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<RoleProtectedRoute roles={[blocked]}><div>Blocked dashboard</div></RoleProtectedRoute>);
    expect(screen.getByRole("heading", { name: destination })).toBeInTheDocument();
    expect(screen.queryByText("Blocked dashboard")).not.toBeInTheDocument();
  });

  it("routes an authenticated customer away from login to the customer dashboard", () => {
    mockedUseAuth.mockReturnValue({ user: { id: "u1", name: "Customer", email: "c@example.com", role: "CUSTOMER" }, loading: false, accessToken: "token", login: vi.fn(), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never);
    mount(<Login />);
    expect(screen.getByRole("heading", { name: "Customer dashboard" })).toBeInTheDocument();
  });

  it.each([
    { role: "CUSTOMER", destination: "Customer dashboard", path: "/customer/dashboard" },
    { role: "ORGANIZER", destination: "Organizer dashboard", path: "/organizer/dashboard" },
    { role: "ADMIN", destination: "Admin dashboard", path: "/admin/dashboard" },
  ] as const)("routes a successful $role login using the authenticated user role", async ({ role, destination, path }) => {
    const backendUser = { id: "u1", name: "Verified User", email: "user@example.com", role, organizerStatus: role === "ORGANIZER" ? "PENDING" : undefined };
    const login = vi.fn().mockResolvedValue(undefined);
    mockedUseAuth.mockImplementation(() => {
      const [user, setUser] = useState<typeof backendUser | null>(null);
      return { user, loading: false, accessToken: null, login: async () => { await login(); setUser(backendUser); }, register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never;
    });
    const { container } = render(<MemoryRouter initialEntries={["/login"]}><Routes><Route path="/login" element={<Login />} /><Route path={path} element={<h1>{destination}</h1>} /></Routes></MemoryRouter>);
    fireEvent.change(container.querySelector("#email")!, { target: { value: "user@example.com" } });
    fireEvent.change(container.querySelector("#password")!, { target: { value: "secure-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("heading", { name: destination })).toBeInTheDocument();
    expect(login).toHaveBeenCalledOnce();
  });

  it("returns a customer to a safe event destination after login", async () => {
    const backendUser = { id: "u1", name: "Verified Customer", email: "customer@example.com", role: "CUSTOMER" as const };
    const login = vi.fn().mockResolvedValue(undefined);
    mockedUseAuth.mockImplementation(() => {
      const [user, setUser] = useState<typeof backendUser | null>(null);
      return { user, loading: false, accessToken: null, login: async () => { await login(); setUser(backendUser); }, register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never;
    });
    const { container } = render(<MemoryRouter initialEntries={["/login?returnTo=%2Fevents%2Fevent-123"]}><Routes><Route path="/login" element={<Login />} /><Route path="/events/:id" element={<h1>Selected event</h1>} /><Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} /></Routes></MemoryRouter>);
    fireEvent.change(container.querySelector("#email")!, { target: { value: "customer@example.com" } });
    fireEvent.change(container.querySelector("#password")!, { target: { value: "secure-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("heading", { name: "Selected event" })).toBeInTheDocument();
  });

  it("rejects an external returnTo and uses the authenticated role dashboard", async () => {
    const backendUser = { id: "u1", name: "Verified Customer", email: "customer@example.com", role: "CUSTOMER" as const };
    mockedUseAuth.mockImplementation(() => {
      const [user, setUser] = useState<typeof backendUser | null>(null);
      return { user, loading: false, accessToken: null, login: async () => setUser(backendUser), register: vi.fn(), logout: vi.fn(), refresh: vi.fn() } as never;
    });
    const { container } = render(<MemoryRouter initialEntries={["/login?returnTo=https%3A%2F%2Fevil.example%2Fadmin"]}><Routes><Route path="/login" element={<Login />} /><Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} /><Route path="/events/:id" element={<h1>Event details</h1>} /></Routes></MemoryRouter>);
    fireEvent.change(container.querySelector("#email")!, { target: { value: "customer@example.com" } });
    fireEvent.change(container.querySelector("#password")!, { target: { value: "secure-password" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByRole("heading", { name: "Customer dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Event details" })).not.toBeInTheDocument();
  });

  it("renders the role dashboard and calls logout", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    mockedUseAuth.mockReturnValue({ user: { id: "u1", name: "Customer", email: "c@example.com", role: "CUSTOMER" }, loading: false, accessToken: "token", login: vi.fn(), register: vi.fn(), logout, refresh: vi.fn() } as never);
    mount(<Dashboard role="CUSTOMER" />);
    expect(screen.getByRole("heading", { name: "Customer dashboard" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /log out/i }));
    await waitFor(() => expect(logout).toHaveBeenCalledOnce());
  });
});
