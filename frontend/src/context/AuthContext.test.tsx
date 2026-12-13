import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import { ProtectedRoute } from "../components/auth/ProtectedRoute";
import { RoleProtectedRoute } from "../components/auth/RoleProtectedRoute";

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), clearAuthTokens: vi.fn() }));
vi.mock("../services/authService", () => ({
  authService: { refresh: mocks.refresh },
  clearAuthTokens: mocks.clearAuthTokens,
}));

function mountProtectedAdmin() {
  return render(<AuthProvider><MemoryRouter initialEntries={["/admin/dashboard"]}><Routes>
    <Route path="/admin/dashboard" element={<ProtectedRoute><RoleProtectedRoute roles={["ADMIN"]}><h1>Admin dashboard</h1></RoleProtectedRoute></ProtectedRoute>} />
    <Route path="/login" element={<h1>Login page</h1>} />
  </Routes></MemoryRouter></AuthProvider>);
}

describe("authentication verification and invalidation", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("redirects to login when startup session verification fails", async () => {
    mocks.refresh.mockRejectedValue(new Error("session expired"));
    mountProtectedAdmin();
    expect(await screen.findByRole("heading", { name: "Login page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Admin dashboard" })).not.toBeInTheDocument();
    expect(mocks.clearAuthTokens).toHaveBeenCalled();
  });

  it("removes dashboard access when a later refresh fails", async () => {
    mocks.refresh.mockResolvedValue({ user: { id: "admin-1", name: "Admin", email: "admin@example.com", role: "ADMIN" }, accessToken: "server-token", csrfToken: "csrf" });
    mountProtectedAdmin();
    expect(await screen.findByRole("heading", { name: "Admin dashboard" })).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event("eventsphere:auth-invalid")));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Login page" })).toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Admin dashboard" })).not.toBeInTheDocument();
    expect(mocks.clearAuthTokens).toHaveBeenCalled();
  });
});
