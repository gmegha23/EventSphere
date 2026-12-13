import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), organizerEvents: vi.fn(), organizerDashboard: vi.fn(), organizerBookings: vi.fn(), organizers: vi.fn(), reviewOrganizer: vi.fn(), categories: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { organizerEvents: mocks.organizerEvents, organizerDashboard: mocks.organizerDashboard, organizerBookings: mocks.organizerBookings, organizers: mocks.organizers, reviewOrganizer: mocks.reviewOrganizer } }));
vi.mock("../../services/eventService", () => ({ eventService: { categories: mocks.categories } }));
vi.mock("../../components/admin/AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

import OrganizerDashboardPage from "./OrganizerDashboardPage";
import OrganizerEventsPage from "./OrganizerEventsPage";
import AdminOrganizersPage from "../admin/AdminOrganizersPage";

describe("role workflow dashboards", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.organizerEvents.mockResolvedValue([]); mocks.categories.mockResolvedValue([]); mocks.organizerDashboard.mockResolvedValue({ totalEvents: 0, publishedEvents: 0, totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0, confirmedRevenueMinor: 0, bookingTrend: [], recentBookings: [], upcomingEvents: [], eventPerformance: [] }); });
  it("shows the approval waiting state to pending organizers", () => {
    mocks.useAuth.mockReturnValue({ user: { name: "Host", role: "ORGANIZER", organizerStatus: "PENDING" }, logout: vi.fn() });
    render(<MemoryRouter><OrganizerDashboardPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Your organizer workspace is being prepared" })).toBeInTheDocument();
    expect(screen.getByText(/administrator is reviewing your organization details/i)).toBeInTheDocument();
  });
  it("shows approved organizers their event dashboard", async () => {
    mocks.useAuth.mockReturnValue({ user: { name: "Host", role: "ORGANIZER", organizerStatus: "APPROVED" }, logout: vi.fn() });
    mocks.organizerDashboard.mockResolvedValue({ totalEvents: 1, publishedEvents: 1, totalBookings: 5, confirmedBookings: 3, cancelledBookings: 2, confirmedRevenueMinor: 125000, bookingTrend: [], recentBookings: [], upcomingEvents: [], eventPerformance: [] });
    render(<MemoryRouter><OrganizerDashboardPage /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Welcome back, Host." })).toBeInTheDocument();
    expect(await screen.findByText(/1,250/)).toBeInTheDocument();
    expect(screen.getByText("Confirmed Bookings").nextElementSibling).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: "Create Event" })).toHaveAttribute("href", "/organizer/events/new");
    expect(screen.getByRole("link", { name: /All bookings/i })).toHaveAttribute("href", "/organizer/bookings");
  });
  it("links each organizer event to its bookings", async () => {
    mocks.useAuth.mockReturnValue({ user: { name: "Host", role: "ORGANIZER", organizerStatus: "APPROVED" }, logout: vi.fn() });
    mocks.organizerEvents.mockResolvedValue([{ id: "event-1", code: "concert", title: "Organizer Concert", status: "PUBLISHED", startsAt: new Date().toISOString(), availableSeats: 4, capacity: 10, venue: { name: "Hall", city: "Pune", address: "Main Road", country: "India", timezone: "Asia/Kolkata" }, category: "Music", categoryId: "music", ticketPrice: 100, description: "Concert", bannerUrl: "", endsAt: new Date().toISOString(), featured: false, reservedSeats: 0, soldSeats: 0, totalSeats: 10, ticketPriceMinor: 10000, isPast: false, isSoldOut: false }]);
    render(<MemoryRouter><OrganizerEventsPage /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Organizer Concert" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View Bookings/i })).toHaveAttribute("href", "/organizer/events/event-1/bookings");
  });
  it("shows rejected organizers their rejection reason", () => {
    mocks.useAuth.mockReturnValue({ user: { name: "Host", role: "ORGANIZER", organizerStatus: "REJECTED", rejectionReason: "Please provide organization documents." }, logout: vi.fn() });
    render(<MemoryRouter><OrganizerDashboardPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Your organizer application needs attention" })).toBeInTheDocument();
    expect(screen.getByText("Please provide organization documents.")).toBeInTheDocument();
    expect(mocks.organizerEvents).not.toHaveBeenCalled();
  });
  it("shows server organizer requests and calls the approval endpoint action", async () => {
    mocks.organizers.mockResolvedValue({ data: [{ id: "org-1", name: "Maya Host", email: "host@example.test", organizationName: "Maya Events", website: "", bio: "Live events", status: "PENDING", rejectionReason: "", registeredAt: new Date().toISOString() }], counts: { PENDING: 1, APPROVED: 0, REJECTED: 0 } });
    mocks.reviewOrganizer.mockResolvedValue({});
    render(<MemoryRouter><AdminOrganizersPage /></MemoryRouter>);
    expect(await screen.findByText("Maya Events")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(mocks.reviewOrganizer).toHaveBeenCalledWith("org-1", "approve", undefined));
  });
});

