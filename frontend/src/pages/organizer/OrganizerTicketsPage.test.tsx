import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ organizerTicketSummary: vi.fn(), organizerCheckIns: vi.fn(), verifyTicket: vi.fn() }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { organizerTicketSummary: mocks.organizerTicketSummary, organizerCheckIns: mocks.organizerCheckIns, verifyTicket: mocks.verifyTicket } }));
vi.mock("../../services/authService", () => ({ getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Ticket request failed" }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "org-1", name: "Maya Organizer", role: "ORGANIZER" } }) }));
import OrganizerTicketsPage from "./OrganizerTicketsPage";

const summary = { totalTicketsSold: 7, totalBookings: 4, ticketsCheckedIn: 3, ticketsNotCheckedIn: 4, cancelledBookings: 1 };
const history = { data: [{ id: "b1", reference: "ES-CHECKED-1", customer: { name: "Asha Buyer", email: "asha@example.test" }, event: { title: "Winter Music" }, ticketQuantity: 3, checkedAt: "2026-12-13T12:00:00.000Z", checkedInBy: "org-1" }], pagination: { page: 1, limit: 10, total: 1, pages: 1 } };
const checkedIn = { result: "VALID", status: "CHECKED_IN", checkedAt: "2026-12-13T12:00:00.000Z", booking: { id: "b1", reference: "ES-CHECKED-1", ticketQuantity: 3, totalMinor: 4500, currency: "INR" }, customer: { name: "Asha Buyer", email: "asha@example.test" }, event: { id: "e1", title: "Winter Music", startsAt: "2027-02-10T10:00:00Z", venue: { name: "City Hall", address: "1 Main Street", city: "Pune", country: "India" } }, organizer: { organizationName: "Maya Live" } };

describe("Organizer ticket scanning and management", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.organizerTicketSummary.mockResolvedValue(summary); mocks.organizerCheckIns.mockResolvedValue(history); mocks.verifyTicket.mockResolvedValue(checkedIn); });
  it("shows quantity-based statistics and manually checks in a whole booking", async () => {
    render(<OrganizerTicketsPage />);
    expect(await screen.findByText("Tickets checked in")).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "p" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Manual ticket token"), { target: { value: "manual-secure-token" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify ticket" }));
    expect(await screen.findByText("Booking checked in successfully")).toBeInTheDocument();
    expect(screen.getAllByText("ES-CHECKED-1")).toHaveLength(2);
    expect(screen.getByText("Asha Buyer · asha@example.test")).toBeInTheDocument();
    expect(mocks.verifyTicket).toHaveBeenCalledWith("manual-secure-token");
  });
  it("searches the paginated check-in history and displays verification errors", async () => {
    mocks.verifyTicket.mockRejectedValueOnce(new Error("CANCELLED"));
    render(<OrganizerTicketsPage />);
    fireEvent.change(screen.getByLabelText("Search check-in history"), { target: { value: "Asha" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(mocks.organizerCheckIns).toHaveBeenCalledWith({ q: "Asha", page: 1, limit: 10 }));
    fireEvent.change(screen.getByLabelText("Manual ticket token"), { target: { value: "bad-token" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify ticket" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This booking was cancelled");
  });
  it("shows retryable summary and history load errors", async () => {
    mocks.organizerTicketSummary.mockRejectedValueOnce(new Error("Offline"));
    render(<OrganizerTicketsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
    mocks.organizerTicketSummary.mockResolvedValueOnce(summary);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Tickets checked in")).toBeInTheDocument();
  });
});
