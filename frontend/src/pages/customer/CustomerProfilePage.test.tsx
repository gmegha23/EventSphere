import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), changePassword: vi.fn(), refresh: vi.fn() }));
vi.mock("../../services/authService", () => ({
  authService: { customerProfile: mocks.get, updateCustomerProfile: mocks.update, changeCustomerPassword: mocks.changePassword },
  getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Profile request failed",
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "customer-1", name: "Asha Rao", email: "asha@example.test", role: "CUSTOMER" }, refresh: mocks.refresh, logout: vi.fn() }) }));
import CustomerProfilePage from "./CustomerProfilePage";

const profile = { id: "customer-1", name: "Asha Rao", email: "asha@example.test", role: "CUSTOMER" as const, registeredAt: "2025-02-03T00:00:00.000Z" };
function renderPage() { return render(<MemoryRouter><CustomerProfilePage/></MemoryRouter>); }

describe("customer profile settings", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue(profile); mocks.update.mockResolvedValue({ ...profile, name: "Asha Mehta" }); mocks.changePassword.mockResolvedValue({ accessToken: "new-access-token" }); mocks.refresh.mockResolvedValue(undefined); });

  it("loads the customer's name, email, and fixed customer role", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Customer Profile" })).toBeInTheDocument();
    expect(screen.getAllByText("Asha Rao")).toHaveLength(2);
    expect(screen.getByText("asha@example.test")).toBeInTheDocument();
    expect(screen.getByText("CUSTOMER")).toBeInTheDocument();
  });

  it("updates the full name and refreshes the shared authenticated user", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Mehta" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your profile was updated");
    expect(mocks.update).toHaveBeenCalledWith("Asha Mehta");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Asha Mehta")).toBeInTheDocument();
  });

  it("shows API errors for profile updates and password changes", async () => {
    mocks.update.mockRejectedValueOnce(new Error("Profile save failed"));
    mocks.changePassword.mockRejectedValueOnce(new Error("Current password is incorrect"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha New" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile save failed");
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "old-passphrase" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-passphrase-2027" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "New-passphrase-2027" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));
    await waitFor(() => expect(screen.getAllByRole("alert").some((alert) => alert.textContent === "Current password is incorrect")).toBe(true));
  });

  it("validates matching passwords before calling the password API", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Customer Profile" });
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "old-passphrase" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-passphrase-2027" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "Different-passphrase-2027" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("New password and confirmation do not match");
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password and reports successful session renewal", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Customer Profile" });
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "old-passphrase" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "New-passphrase-2027" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "New-passphrase-2027" } });
    fireEvent.click(screen.getByRole("button", { name: "Update Password" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Password changed successfully");
    expect(mocks.changePassword).toHaveBeenCalledWith({ currentPassword: "old-passphrase", newPassword: "New-passphrase-2027", confirmPassword: "New-passphrase-2027" });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("shows loading and recoverable profile retrieval errors", async () => {
    mocks.get.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderPage();
    expect(screen.getByRole("status", { name: "Loading profile" })).toBeInTheDocument();
    pending.unmount();
    mocks.get.mockRejectedValueOnce(new Error("Profile API unavailable")).mockResolvedValueOnce(profile);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile API unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(3));
    expect(await screen.findAllByText("Asha Rao")).toHaveLength(2);
  });
});
