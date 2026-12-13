import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), organizerBookings: vi.fn(), organizerEvents: vi.fn(), organizerDashboard: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { organizerBookings: mocks.organizerBookings, organizerEvents: mocks.organizerEvents, organizerDashboard: mocks.organizerDashboard } }));
import OrganizerBookingsPage from "./OrganizerBookingsPage";

const events = [{ id: "event-a", title: "Indigo Concert", status: "PUBLISHED", startsAt: "2030-05-01T18:00:00.000Z", availableSeats: 20, capacity: 20 }];
const booking = { id: "booking-id-1", reference: "ES-ABC123", status: "CONFIRMED" as const, customer: { name: "Alice Customer", email: "alice@example.test" }, event: { id: "event-a", title: "Indigo Concert" }, ticketQuantity: 2, totalMinor: 250000, currency: "INR", bookedAt: "2030-04-01T10:00:00.000Z" };
const result = { data: [booking], pagination: { page: 1, limit: 10, total: 1, pages: 1 } };

function renderPage(path = "/organizer/bookings") {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/organizer/bookings" element={<OrganizerBookingsPage />} />
    <Route path="/organizer/events/:eventId/bookings" element={<OrganizerBookingsPage />} />
  </Routes></MemoryRouter>);
}

describe("organizer bookings page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "organizer-a", name: "Organizer A", role: "ORGANIZER", organizerStatus: "APPROVED" }, logout: vi.fn() });
    mocks.organizerBookings.mockResolvedValue(result);
    mocks.organizerEvents.mockResolvedValue(events);
    mocks.organizerDashboard.mockResolvedValue({ totalBookings: 1, confirmedBookings: 1, cancelledBookings: 0, totalEvents: 1, publishedEvents: 1, confirmedRevenueMinor: 250000, bookingTrend: [], recentBookings: [], upcomingEvents: [], eventPerformance: [] });
  });

  it("renders real booking, customer, event, ticket, amount, date, and status fields", async () => {
    renderPage();
    expect(await screen.findByText("ES-ABC123")).toBeInTheDocument();
    expect(screen.getByText("Alice Customer")).toBeInTheDocument();
    expect(screen.getByText("alice@example.test")).toBeInTheDocument();
    expect(screen.getAllByText("Indigo Concert").length).toBeGreaterThan(0);
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("₹2,500.00")).toBeInTheDocument();
    expect(screen.getByText("CONFIRMED")).toBeInTheDocument();
  });

  it("applies customer search, event, and status filters together", async () => {
    renderPage();
    await screen.findByText("ES-ABC123");
    fireEvent.change(screen.getByLabelText("Search bookings"), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText("Filter by event"), { target: { value: "event-a" } });
    fireEvent.change(screen.getByLabelText("Filter by booking status"), { target: { value: "CANCELLED" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(mocks.organizerBookings).toHaveBeenLastCalledWith({ q: "Alice", eventId: "event-a", status: "CANCELLED", page: 1, limit: 10 }));
  });

  it("keeps cancelled bookings visible in the history with their updated status", async () => {
    mocks.organizerBookings.mockResolvedValueOnce({ ...result, data: [{ ...booking, status: "CANCELLED" }] });
    renderPage();
    expect(await screen.findByText("CANCELLED")).toBeInTheDocument();
    expect(screen.getByText("ES-ABC123")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument();
  });

  it("scopes an event-specific view to its event through the existing bookings endpoint", async () => {
    renderPage("/organizer/events/event-a/bookings");
    expect(await screen.findByRole("heading", { name: "Indigo Concert" })).toBeInTheDocument();
    expect(mocks.organizerBookings).toHaveBeenCalledWith({ q: undefined, eventId: "event-a", status: undefined, page: 1, limit: 10 });
    expect(screen.getByLabelText("Filter by event")).toBeDisabled();
  });

  it("shows empty, loading, and retryable error states", async () => {
    mocks.organizerBookings.mockResolvedValueOnce({ data: [], pagination: { page: 1, limit: 10, total: 0, pages: 0 } });
    const empty = renderPage();
    expect(await screen.findByRole("heading", { name: "No bookings yet" })).toBeInTheDocument();
    empty.unmount();

    mocks.organizerBookings.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Loading bookings");
    pending.unmount();

    mocks.organizerBookings.mockRejectedValueOnce(new Error("Bookings API unavailable")).mockResolvedValueOnce(result);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Bookings API unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.organizerBookings).toHaveBeenCalledTimes(4));
    expect(await screen.findByText("ES-ABC123")).toBeInTheDocument();
  });
});
