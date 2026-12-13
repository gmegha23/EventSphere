import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), adminDashboard: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { adminDashboard: mocks.adminDashboard } }));

import AdminDashboardPage from "./AdminDashboardPage";
import type { AdminDashboardSummary } from "../../services/workflowService";

const response: AdminDashboardSummary = {
  reportingPeriod: { from: "2026-03-01", to: "2026-03-31" },
  lifetime: {
    totalCustomers: 14, totalOrganizers: 6, pendingOrganizerApplications: 2, approvedOrganizers: 4,
    totalEvents: 12, publishedEvents: 8, pendingEventReviews: 1,
    totalBookings: 48, confirmedBookings: 41, cancelledBookings: 7, confirmedRevenueMinor: 1845000,
  },
  period: {
    newCustomers: 3, newOrganizerApplications: 2, newEvents: 4, publishedEvents: 2,
    pendingSubmissions: 1, approvedEvents: 2, rejectedEvents: 1,
    totalBookings: 9, confirmedBookings: 7, cancelledBookings: 2, confirmedRevenueMinor: 325000,
  },
  analytics: {
    monthlyBookings: [{ month: "2026-03-01T00:00:00.000Z", totalBookings: 9, confirmedBookings: 7, cancelledBookings: 2, confirmedRevenueMinor: 325000 }],
    bookingStatusDistribution: [{ status: "CONFIRMED", bookings: 7 }, { status: "CANCELLED", bookings: 2 }],
    eventCategoryDistribution: [{ category: "Live Music", bookings: 5 }, { category: "Theater", bookings: 4 }],
    topEventsByTickets: [{ eventId: "event-1", title: "Indigo Concert", ticketQuantity: 18, confirmedBookings: 8, confirmedRevenueMinor: 225000 }],
    topOrganizersByRevenue: [{ organizerId: "organizer-1", name: "Rowan Live", organizationName: "Rowan Live Co", confirmedRevenueMinor: 225000, confirmedBookings: 8 }],
  },
  recentActivity: [{ id: "booking-1", type: "BOOKING", title: "Booking recorded", description: "Asha · Indigo Concert", occurredAt: "2026-03-25T12:00:00.000Z", status: "CONFIRMED" }],
};

function renderDashboard() { return render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>); }
function dateInput(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; }

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverStub);
afterAll(() => vi.unstubAllGlobals());

describe("Admin dashboard analytics", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", name: "Admin User", role: "ADMIN" }, logout: vi.fn() });
    mocks.adminDashboard.mockResolvedValue(response);
  });

  it("shows lifetime totals separately from selected-period analytics", async () => {
    renderDashboard();
    expect(await screen.findByRole("heading", { name: "Lifetime totals" })).toBeInTheDocument();
    expect(screen.getByText(/^Activity from /)).toBeInTheDocument();
    expect(screen.getByText("Total Customers")).toBeInTheDocument();
    expect(screen.getAllByText("Confirmed Revenue").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Monthly booking trends" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Monthly confirmed revenue" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Booking status distribution" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bookings by event category" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Top 5 events by ticket sales" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Top 5 organizers by revenue" })).toBeInTheDocument();
    expect(screen.getByText("Booking recorded")).toBeInTheDocument();
  });

  it("loads the selected preset and applies a custom reporting range", async () => {
    renderDashboard();
    await screen.findByRole("heading", { name: "Lifetime totals" });
    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "7days" } });
    const today = new Date();
    const start = new Date(today); start.setDate(start.getDate() - 6);
    await waitFor(() => expect(mocks.adminDashboard).toHaveBeenLastCalledWith({ from: dateInput(start), to: dateInput(today) }));

    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Custom start date"), { target: { value: "2026-03-01" } });
    fireEvent.change(screen.getByLabelText("Custom end date"), { target: { value: "2026-03-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(mocks.adminDashboard).toHaveBeenLastCalledWith({ from: "2026-03-01", to: "2026-03-31" }));
  });

  it("rejects invalid custom ranges before making a request", async () => {
    renderDashboard();
    await screen.findByRole("heading", { name: "Lifetime totals" });
    const callCount = mocks.adminDashboard.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Date range"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Custom start date"), { target: { value: "2024-01-01" } });
    fireEvent.change(screen.getByLabelText("Custom end date"), { target: { value: "2026-03-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert")).toHaveTextContent("limited to 366 days");
    expect(mocks.adminDashboard).toHaveBeenCalledTimes(callCount);
  });

  it("shows empty states instead of invented chart or activity data", async () => {
    mocks.adminDashboard.mockResolvedValueOnce({
      ...response,
      period: { ...response.period, totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0, confirmedRevenueMinor: 0 },
      analytics: { monthlyBookings: [], bookingStatusDistribution: [], eventCategoryDistribution: [], topEventsByTickets: [], topOrganizersByRevenue: [] },
      recentActivity: [],
    });
    renderDashboard();
    expect(await screen.findByText("No booking trends are available in this period.")).toBeInTheDocument();
    expect(screen.getByText("No confirmed revenue is available in this period.")).toBeInTheDocument();
    expect(screen.getByText("No category activity is available in this period.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No recent activity" })).toBeInTheDocument();
  });

  it("shows loading and retryable API errors", async () => {
    mocks.adminDashboard.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderDashboard();
    expect(screen.getByRole("status", { name: "Loading dashboard analytics" })).toBeInTheDocument();
    loading.unmount();

    mocks.adminDashboard.mockRejectedValueOnce(new Error("dashboard offline")).mockResolvedValueOnce(response);
    renderDashboard();
    expect(await screen.findByRole("alert")).toHaveTextContent("dashboard offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Lifetime totals" })).toBeInTheDocument();
  });
});
