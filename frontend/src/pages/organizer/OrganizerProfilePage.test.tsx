import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ refreshUser: vi.fn(), organizerProfile: vi.fn(), updateOrganizerProfile: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ refreshUser: mocks.refreshUser }) }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { organizerProfile: mocks.organizerProfile, updateOrganizerProfile: mocks.updateOrganizerProfile } }));

import OrganizerProfilePage from "./OrganizerProfilePage";

const profile = { name: "Taylor Host", email: "taylor@example.test", organizationName: "Taylor Events", about: "Local concerts", website: "https://example.test", status: "APPROVED", rejectionReason: "", registeredAt: "2025-01-01T00:00:00.000Z" };

describe("Organizer profile settings", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.organizerProfile.mockResolvedValue(profile); mocks.updateOrganizerProfile.mockResolvedValue({ ...profile, name: "Taylor Updated" }); mocks.refreshUser.mockResolvedValue({}); });

  it("loads account details and supports a profile edit with auth refresh", async () => {
    render(<OrganizerProfilePage />);
    expect(await screen.findByDisplayValue("taylor@example.test")).toBeDisabled();
    expect(screen.getByText("ORGANIZER")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Account holder name"), { target: { value: "Taylor Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(mocks.updateOrganizerProfile).toHaveBeenCalledWith({ name: "Taylor Updated", organizationName: "Taylor Events", about: "Local concerts", website: "https://example.test" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your profile has been saved");
    expect(mocks.refreshUser).toHaveBeenCalledOnce();
  });

  it("shows recoverable profile errors", async () => {
    mocks.organizerProfile.mockRejectedValueOnce(new Error("Profile service unavailable"));
    render(<OrganizerProfilePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile service unavailable");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
