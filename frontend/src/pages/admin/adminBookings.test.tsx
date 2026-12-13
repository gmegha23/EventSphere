import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(), adminBookingSummary: vi.fn(), adminBookings: vi.fn(), adminBooking: vi.fn(), eventList: vi.fn(),
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/workflowService", () => ({ workflowApi: {
  adminBookingSummary: mocks.adminBookingSummary, adminBookings: mocks.adminBookings, adminBooking: mocks.adminBooking,
} }));
vi.mock("../../services/eventService", () => ({ eventService: { list: mocks.eventList } }));

import AdminBookingsPage from "./AdminBookingsPage";
import AdminBookingDetailsPage from "./AdminBookingDetailsPage";
import type { AdminBooking, AdminBookingDetails } from "../../services/workflowService";

const row: AdminBooking = {
  id: "booking-1", reference: "ES-ADMIN-BOOKING-1", status: "CONFIRMED",
  customer: { id: "customer-1", name: "Asha Customer", email: "asha@example.test" },
  event: { id: "event-1", title: "Indigo Concert", venue: "Riverside Hall", city: "Pune" },
  organizer: { id: "organizer-1", name: "Rowan Organizer", email: "rowan@example.test", organizationName: "Rowan Live" },
  ticketQuantity: 2, totalMinor: 5000, currency: "INR", bookedAt: "2026-10-02T10:00:00.000Z",
};
const result = (data: AdminBooking[] = [row], total = data.length, page = 1, pages = 1) => ({ data, pagination: { page, limit: 10, total, pages } });
const summary = { totalBookings: 3, confirmedBookings: 2, cancelledBookings: 1, confirmedRevenueMinor: 8000 };
const detail: AdminBookingDetails = {
  ...row, event: { id: "event-1", code: "EV-1", title: "Indigo Concert", startsAt: "2027-02-10T18:00:00.000Z", endsAt: "2027-02-10T21:00:00.000Z", venue: { name: "Riverside Hall", address: "1 Main Road", city: "Pune", country: "India" } },
  organizer: row.organizer, tickets: [{ name: "General Admission", quantity: 2, unitPriceMinor: 2500, totalPriceMinor: 5000, currency: "INR" }],
  subtotalMinor: 5000, discountMinor: 0, taxMinor: 0, updatedAt: "2026-10-02T10:00:00.000Z",
};

function renderList() {
  return render(<MemoryRouter initialEntries={["/admin/bookings"]}><Routes>
    <Route path="/admin/bookings" element={<AdminBookingsPage />} />
    <Route path="/admin/bookings/:bookingId" element={<AdminBookingDetailsPage />} />
  </Routes></MemoryRouter>);
}
function renderDetails() {
  return render(<MemoryRouter initialEntries={["/admin/bookings/booking-1"]}><Routes>
    <Route path="/admin/bookings" element={<AdminBookingsPage />} />
    <Route path="/admin/bookings/:bookingId" element={<AdminBookingDetailsPage />} />
  </Routes></MemoryRouter>);
}

describe("Admin all bookings", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", name: "Admin User", role: "ADMIN" }, logout: vi.fn() });
    mocks.adminBookingSummary.mockResolvedValue(summary);
    mocks.adminBookings.mockResolvedValue(result());
    mocks.adminBooking.mockResolvedValue(detail);
    mocks.eventList.mockResolvedValue({ data: [{ id: "event-1", title: "Indigo Concert" }] });
  });

  it("shows live booking metrics and all-customer booking fields", async () => {
    renderList();
    expect((await screen.findAllByText("ES-ADMIN-BOOKING-1")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Asha Customer").length).toBeGreaterThan(0);
    expect(screen.getAllByText("asha@example.test").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Indigo Concert").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rowan Organizer").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("₹50.00").length).toBeGreaterThan(0);
    expect(await screen.findByText("₹80.00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All Bookings" })).toHaveAttribute("aria-current", "page");
  });

  it("searches and filters by status, event, and date range together", async () => {
    renderList();
    await screen.findAllByText("ES-ADMIN-BOOKING-1");
    fireEvent.change(screen.getByLabelText("Search bookings"), { target: { value: "asha@example.test" } });
    fireEvent.change(screen.getByLabelText("Filter by booking status"), { target: { value: "CONFIRMED" } });
    fireEvent.change(screen.getByLabelText("Filter by event"), { target: { value: "event-1" } });
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-10-01" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-10-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(mocks.adminBookings).toHaveBeenLastCalledWith({ q: "asha@example.test", status: "CONFIRMED", eventId: "event-1", from: "2026-10-01", to: "2026-10-31", page: 1, limit: 10 }));
  });

  it("clears the filters and paginates server results", async () => {
    mocks.adminBookings.mockResolvedValueOnce(result([row], 11, 1, 2)).mockResolvedValueOnce(result([{ ...row, id: "booking-2", reference: "ES-ADMIN-BOOKING-2" }], 11, 2, 2));
    renderList();
    expect((await screen.findAllByText("ES-ADMIN-BOOKING-1")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect((await screen.findAllByText("ES-ADMIN-BOOKING-2")).length).toBeGreaterThan(0);
    expect(mocks.adminBookings).toHaveBeenLastCalledWith({ q: undefined, status: undefined, eventId: undefined, from: undefined, to: undefined, page: 2, limit: 10 });
    fireEvent.change(screen.getByLabelText("Search bookings"), { target: { value: "old query" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByLabelText("Search bookings")).toHaveValue("");
  });

  it("shows empty, loading, and retryable list errors", async () => {
    mocks.adminBookings.mockResolvedValueOnce(result([]));
    const empty = renderList();
    expect(await screen.findByRole("heading", { name: "No bookings yet" })).toBeInTheDocument();
    empty.unmount();

    mocks.adminBookings.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderList();
    expect(screen.getByRole("status", { name: "Loading bookings" })).toBeInTheDocument();
    loading.unmount();

    mocks.adminBookings.mockRejectedValueOnce(new Error("booking service offline")).mockResolvedValueOnce(result());
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent("booking service offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findAllByText("ES-ADMIN-BOOKING-1")).length).toBeGreaterThan(0);
  });

  it("shows safe booking details and retryable errors without mutation actions", async () => {
    mocks.adminBooking.mockRejectedValueOnce(new Error("booking details unavailable")).mockResolvedValueOnce(detail);
    renderDetails();
    expect(await screen.findByRole("alert")).toHaveTextContent("booking details unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("General Admission")).toBeInTheDocument();
    expect(screen.getByText("Rowan Organizer")).toBeInTheDocument();
    expect(screen.getAllByText("₹50.00").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /cancel|delete|change status/i })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("passwordHash");
    expect(document.body.textContent).not.toContain("refreshToken");
  });
});
