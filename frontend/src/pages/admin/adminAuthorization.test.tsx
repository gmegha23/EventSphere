import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "../../components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "../../components/auth/RoleProtectedRoute";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));

const adminPaths = [
  "/admin/dashboard", "/admin/organizers", "/admin/review", "/admin/events",
  "/admin/events/new", "/admin/events/event-1", "/admin/events/event-1/edit",
  "/admin/bookings", "/admin/bookings/booking-1",
];

function CurrentPath() {
  const location = useLocation();
  return <output data-testid="current-path">{location.pathname}</output>;
}

function renderAt(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    {adminPaths.map((adminPath) => <Route key={adminPath} path={adminPath} element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><h1>Admin-only page</h1></RoleProtectedRoute></ProtectedRoute>} />)}
    <Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} />
    <Route path="/organizer/dashboard" element={<h1>Organizer dashboard</h1>} />
    <Route path="/login" element={<h1>Login page</h1>} />
    <Route path="*" element={<CurrentPath />} />
  </Routes></MemoryRouter>);
}

describe("Admin frontend route authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(adminPaths)("denies CUSTOMER access to %s and redirects to their dashboard", (path) => {
    mocks.useAuth.mockReturnValue({ user: { id: "customer-1", role: "CUSTOMER" }, loading: false });
    renderAt(path);
    expect(screen.getByRole("heading", { name: "Customer dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Admin-only page" })).not.toBeInTheDocument();
  });

  it.each(adminPaths)("denies ORGANIZER access to %s and redirects to their dashboard", (path) => {
    mocks.useAuth.mockReturnValue({ user: { id: "organizer-1", role: "ORGANIZER" }, loading: false });
    renderAt(path);
    expect(screen.getByRole("heading", { name: "Organizer dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Admin-only page" })).not.toBeInTheDocument();
  });

  it.each(adminPaths)("allows ADMIN access to %s", (path) => {
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", role: "ADMIN" }, loading: false });
    renderAt(path);
    expect(screen.getByRole("heading", { name: "Admin-only page" })).toBeInTheDocument();
  });

  it("redirects a guest to login", () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false });
    renderAt("/admin/dashboard");
    expect(screen.getByRole("heading", { name: "Login page" })).toBeInTheDocument();
  });
});
