import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(), eventReport: vi.fn(), organizerReport: vi.fn(), revenueReport: vi.fn(), bookings: vi.fn(),
  downloadCsv: vi.fn(),
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../components/admin/AdminShell", () => ({ AdminShell: ({ children, title }: { children: React.ReactNode; title: string }) => <main><h1>{title}</h1>{children}</main> }));
vi.mock("../../services/workflowService", () => ({ workflowApi: {
  adminEventReport: mocks.eventReport, adminOrganizerReport: mocks.organizerReport,
  adminRevenueReport: mocks.revenueReport, adminBookings: mocks.bookings,
} }));
vi.mock("../../services/adminReportsCsv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/adminReportsCsv")>()), downloadCsv: mocks.downloadCsv,
}));

import AdminReportsPage from "./AdminReportsPage";
import type { AdminBooking, AdminEventReportRow, AdminOrganizerReportRow, AdminRevenueReport } from "../../services/workflowService";
import { createCsv } from "../../services/adminReportsCsv";

const event: AdminEventReportRow = { id: "event-1", title: 'Summer, "Sound"', category: "Music", organizerName: "Morgan Events", startsAt: "2027-05-20T12:00:00.000Z", venue: "Central Hall", city: "Pune", capacity: 100, availableSeats: 70, ticketsSold: 30, confirmedBookings: 12, cancelledBookings: 2, confirmedRevenueMinor: 75000 };
const organizer: AdminOrganizerReportRow = { id: "org-1", name: "Morgan Events", organizationName: "Morgan Concerts", status: "APPROVED", totalEvents: 4, publishedEvents: 3, confirmedBookings: 12, confirmedRevenueMinor: 75000 };
const booking: AdminBooking = { id: "booking-1", reference: "ES-REPORT-1", status: "CONFIRMED", customer: { id: "customer-1", name: "Asha", email: "asha@example.test" }, event: { id: "event-1", title: "Summer Sound", venue: "Central Hall", city: "Pune" }, organizer: { id: "org-1", name: "Morgan Events", email: "morgan@example.test", organizationName: "Morgan Concerts" }, ticketQuantity: 2, totalMinor: 5000, currency: "INR", bookedAt: "2026-04-12T10:00:00.000Z" };
const page = <T,>(data: T[]) => ({ data, pagination: { page: 1, limit: 20, total: data.length, pages: data.length ? 1 : 0 } });
const revenue: AdminRevenueReport = { reportingPeriod: { from: "2026-04-01", to: "2026-04-30" }, grossConfirmedBookingAmountMinor: 75000, monthlyRevenue: [{ month: "2026-04-01T00:00:00.000Z", confirmedRevenueMinor: 75000 }], bookingStatusDistribution: [{ status: "CONFIRMED", bookings: 12 }, { status: "CANCELLED", bookings: 2 }], revenueByEvent: [{ eventId: event.id, title: event.title, confirmedRevenueMinor: 75000, confirmedBookings: 12 }], revenueByOrganizer: [{ organizerId: organizer.id, name: organizer.name, organizationName: organizer.organizationName, confirmedRevenueMinor: 75000, confirmedBookings: 12 }], paymentSettlementAvailable: false };
function renderPage() { return render(<MemoryRouter><AdminReportsPage /></MemoryRouter>); }

describe("Admin reports and analytics", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", name: "Admin", role: "ADMIN" }, logout: vi.fn() });
    mocks.eventReport.mockResolvedValue(page([event]));
    mocks.organizerReport.mockResolvedValue(page([organizer]));
    mocks.revenueReport.mockResolvedValue(revenue);
    mocks.bookings.mockResolvedValue(page([booking]));
  });

  it("renders live event sales and applies a custom date range", async () => {
    renderPage();
    expect((await screen.findAllByText('Summer, "Sound"')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/30.*70/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Reporting period"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Custom report start date"), { target: { value: "2026-04-01" } });
    fireEvent.change(screen.getByLabelText("Custom report end date"), { target: { value: "2026-04-30" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Apply" })[0]);
    await waitFor(() => expect(mocks.eventReport).toHaveBeenLastCalledWith({ from: "2026-04-01", to: "2026-04-30", q: undefined, page: 1, limit: 20 }));
  });

  it("rejects an oversized custom reporting range", async () => {
    renderPage(); await screen.findAllByText('Summer, "Sound"');
    fireEvent.change(screen.getByLabelText("Reporting period"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Custom report start date"), { target: { value: "2024-01-01" } });
    fireEvent.change(screen.getByLabelText("Custom report end date"), { target: { value: "2026-04-30" } });
    const count = mocks.eventReport.mock.calls.length;
    fireEvent.click(screen.getAllByRole("button", { name: "Apply" })[0]);
    expect(screen.getByRole("alert")).toHaveTextContent("limited to 366 days");
    expect(mocks.eventReport).toHaveBeenCalledTimes(count);
  });

  it("filters organizer and booking categories using their existing report APIs", async () => {
    renderPage(); await screen.findAllByText('Summer, "Sound"');
    fireEvent.click(screen.getByRole("tab", { name: "Organizer Reports" }));
    expect((await screen.findAllByText("Morgan Concerts")).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Search report"), { target: { value: "Morgan" } });
    fireEvent.change(screen.getByLabelText("Report status"), { target: { value: "APPROVED" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(mocks.organizerReport).toHaveBeenLastCalledWith(expect.objectContaining({ q: "Morgan", status: "APPROVED", page: 1, limit: 20 })));
    fireEvent.click(screen.getByRole("tab", { name: "Booking Reports" }));
    expect((await screen.findAllByText("ES-REPORT-1")).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Search report"), { target: { value: "asha@example.test" } });
    fireEvent.change(screen.getByLabelText("Report status"), { target: { value: "CONFIRMED" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(mocks.bookings).toHaveBeenLastCalledWith(expect.objectContaining({ q: "asha@example.test", status: "CONFIRMED", page: 1, limit: 20 })));
  });

  it("shows gross confirmed revenue and clearly distinguishes settlement data", async () => {
    renderPage(); fireEvent.click(screen.getByRole("tab", { name: "Revenue Reports" }));
    expect(await screen.findByText("Gross confirmed booking amounts")).toBeInTheDocument();
    expect(screen.getByText("Not available")).toBeInTheDocument();
    expect(screen.getByText(/do not represent received payments or profit/)).toBeInTheDocument();
    expect(screen.getByText("CANCELLED")).toBeInTheDocument();
  });

  it("exports the active report from backend data and provides empty, loading and retry states", async () => {
    renderPage(); await screen.findAllByText('Summer, "Sound"');
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(mocks.downloadCsv).toHaveBeenCalledWith(expect.stringMatching(/^eventsphere-events-report-/), expect.stringContaining("Summer")));

    mocks.eventReport.mockResolvedValueOnce(page([]));
    fireEvent.click(screen.getByRole("tab", { name: "Organizer Reports" }));
    await screen.findAllByText("Morgan Concerts");
    fireEvent.click(screen.getByRole("tab", { name: "Event Reports" }));
    expect(await screen.findByRole("heading", { name: "No report data for this period" })).toBeInTheDocument();

    mocks.organizerReport.mockReturnValueOnce(new Promise(() => undefined));
    fireEvent.click(screen.getByRole("tab", { name: "Organizer Reports" }));
    expect(screen.getByRole("status", { name: "Loading report" })).toBeInTheDocument();
  });

  it("quotes CSV cells and prevents spreadsheet formula injection", () => {
    expect(createCsv(["Name", "Note"], [["Asha, \"Live\"", "=HYPERLINK(\"x\")"]])).toBe('"Name","Note"\r\n"Asha, ""Live""","\'=HYPERLINK(""x"")"');
  });

  it("shows a retry action when a report API fails", async () => {
    mocks.eventReport.mockRejectedValueOnce(new Error("reports offline")).mockResolvedValueOnce(page([event]));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("reports offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect((await screen.findAllByText('Summer, "Sound"')).length).toBeGreaterThan(0);
  });
});
