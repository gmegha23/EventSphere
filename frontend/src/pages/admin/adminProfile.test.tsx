import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(), getProfile: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn(),
  refreshUser: vi.fn(), acceptSession: vi.fn(),
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../components/admin/AdminShell", () => ({ AdminShell: ({ children, title }: { children: React.ReactNode; title: string }) => <main><h1>{title}</h1>{children}</main> }));
vi.mock("../../services/authService", () => ({
  authService: { adminProfile: mocks.getProfile, updateAdminProfile: mocks.updateProfile, changeAdminPassword: mocks.changePassword },
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : "Request failed",
}));

import AdminProfilePage from "./AdminProfilePage";
import type { AdminProfile } from "../../services/authService";

const profile: AdminProfile = { id: "admin-1", name: "Avery Administrator", email: "admin@example.test", role: "ADMIN", registeredAt: "2024-02-01T00:00:00.000Z" };
const session = { user: { id: profile.id, name: profile.name, email: profile.email, role: "ADMIN" as const }, accessToken: "rotated-access-token", csrfToken: "rotated-csrf-token" };
function renderPage() { return render(<MemoryRouter><AdminProfilePage /></MemoryRouter>); }

describe("Admin profile and account settings", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: profile.id, name: profile.name, email: profile.email, role: "ADMIN" }, refreshUser: mocks.refreshUser, acceptSession: mocks.acceptSession });
    mocks.getProfile.mockResolvedValue(profile);
    mocks.updateProfile.mockImplementation(async (name: string) => ({ ...profile, name }));
    mocks.changePassword.mockResolvedValue(session);
    mocks.refreshUser.mockResolvedValue(undefined);
  });

  it("displays safe account information and updates the permitted name field", async () => {
    renderPage();
    expect(await screen.findByLabelText("Admin full name")).toHaveValue("Avery Administrator");
    expect(screen.getByLabelText("Admin email")).toHaveValue("admin@example.test");
    expect(screen.getByLabelText("Admin email")).toBeDisabled();
    expect(screen.getByText("ADMIN")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Admin full name"), { target: { value: "Avery Admin Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Profile updated successfully");
    expect(mocks.updateProfile).toHaveBeenCalledWith("Avery Admin Updated");
    expect(mocks.refreshUser).toHaveBeenCalled();
  });

  it("validates password length and confirmation before sending a request", async () => {
    renderPage(); await screen.findByLabelText("Admin full name");
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "current-pass" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Use at least 12 characters")).toBeInTheDocument();
    expect(mocks.changePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-admin-password-86" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "Different-admin-password-86" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Passwords must match")).toBeInTheDocument();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password, accepts the rotated session, and reports success", async () => {
    renderPage(); await screen.findByLabelText("Admin full name");
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "Current-admin-password-42" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-admin-password-86" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "New-admin-password-86" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Other existing sessions have been signed out");
    expect(mocks.changePassword).toHaveBeenCalledWith({ currentPassword: "Current-admin-password-42", newPassword: "New-admin-password-86", confirmPassword: "New-admin-password-86" });
    expect(mocks.acceptSession).toHaveBeenCalledWith(session);
  });

  it("shows API errors and can retry a failed profile load", async () => {
    mocks.getProfile.mockRejectedValueOnce(new Error("profile unavailable")).mockResolvedValueOnce(profile);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("profile unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Admin full name")).toHaveValue(profile.name);
  });

  it("reports incorrect current password errors from the backend", async () => {
    mocks.changePassword.mockRejectedValueOnce(new Error("Current password is incorrect"));
    renderPage(); await screen.findByLabelText("Admin full name");
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "wrong-password" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-admin-password-86" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "New-admin-password-86" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Current password is incorrect"));
  });
});
