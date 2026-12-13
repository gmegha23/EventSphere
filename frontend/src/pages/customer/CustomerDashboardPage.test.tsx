import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { EventPage } from "../../services/eventService";
import CustomerLayout from "../../components/customer/CustomerLayout";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), list: vi.fn(), categories: vi.fn(), logout: vi.fn(), listMine: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/eventService", () => ({ eventService: { list: mocks.list, categories: mocks.categories }, eventError: () => "Events are temporarily unavailable." }));
vi.mock("../../services/bookingService", () => ({ bookingService: { listMine: mocks.listMine } }));
import CustomerDashboardPage from "./CustomerDashboardPage";

const event = {
  id: "event-42", code: "SHOW-42", title: "Jazz Under the Stars", description: "An outdoor music night.", bannerUrl: "https://example.test/jazz.jpg",
  startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z", status: "PUBLISHED", featured: true,
  category: "Music", categoryId: "category-music", venue: { id: "venue-1", name: "Riverside Hall", address: "River Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
  city: "Pune", address: "River Road", ticketPrice: 750, ticketPriceMinor: 75000, capacity: 100, totalSeats: 100,
  availableSeats: 64, reservedSeats: 10, soldSeats: 26, isPast: false, isSoldOut: false,
};
const eventPage = (rows = [event] as unknown as EventPage["data"]): EventPage => ({ data: rows, pagination: { page: 1, limit: 4, total: rows.length, pages: rows.length ? 1 : 0 } });
function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }
function renderDashboard() { return render(<MemoryRouter><CustomerLayout><CustomerDashboardPage /></CustomerLayout><Location /></MemoryRouter>); }

describe("customer dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.logout.mockResolvedValue(undefined);
    mocks.useAuth.mockReturnValue({ user: { id: "customer-1", name: "Maya Patel", email: "maya@example.com", role: "CUSTOMER" }, logout: mocks.logout });
    mocks.list.mockResolvedValue(eventPage());
    mocks.categories.mockResolvedValue([{ id: "category-music", name: "Music", slug: "music", eventCount: 3 }, { id: "category-art", name: "Arts", slug: "arts", eventCount: 1 }]);
    mocks.listMine.mockResolvedValue([]);
  });

  it("welcomes the authenticated customer and shows real event and category data", async () => {
    renderDashboard();
    expect(screen.getByRole("heading", { name: "Welcome back, Maya Patel!" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Explore Events/ })[0]).toHaveAttribute("href", "/events");
    expect(await screen.findByRole("heading", { name: "Jazz Under the Stars" })).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith({ limit: 4, sort: "upcoming" });
    expect(screen.getByRole("link", { name: "View Details" })).toHaveAttribute("href", "/events/event-42");
    expect(screen.getByRole("link", { name: /View All Events/ })).toHaveAttribute("href", "/events");
    expect(await screen.findByRole("link", { name: "Music" })).toHaveAttribute("href", "/events?categoryId=category-music");
    expect(screen.getByRole("link", { name: "Arts" })).toHaveAttribute("href", "/events?categoryId=category-art");
  });

  it("uses a booking empty state instead of inventing activity statistics", async () => {
    renderDashboard();
    expect(await screen.findByText("No booking activity yet")).toBeInTheDocument();
    expect(screen.getByText("Total Bookings").nextElementSibling).toHaveTextContent("0");
    expect(screen.getByText("Upcoming Bookings").nextElementSibling).toHaveTextContent("0");
    expect(screen.getByRole("link", { name: "My Bookings" })).toHaveAttribute("href", "/customer/bookings");
    expect(mocks.listMine).toHaveBeenCalledOnce();
  });

  it("derives booking summaries from the authenticated customer's booking records", async () => {
    mocks.listMine.mockResolvedValue([
      { id: "upcoming-1", reference: "ES-UPCOMING", status: "CONFIRMED", totalPrice: 900, bookedAt: "2026-12-01T10:00:00.000Z", event: { title: "Future show", endsAt: "2027-08-14T21:00:00.000Z" } },
      { id: "completed-1", reference: "ES-COMPLETE", status: "CONFIRMED", totalPrice: 700, bookedAt: "2026-11-01T10:00:00.000Z", event: { title: "Past show", endsAt: "2026-08-14T21:00:00.000Z" } },
      { id: "cancelled-1", reference: "ES-CANCELLED", status: "CANCELLED", totalPrice: 300, bookedAt: "2026-10-01T10:00:00.000Z", event: { title: "Cancelled show", endsAt: "2027-09-14T21:00:00.000Z" } },
    ]);
    renderDashboard();
    await waitFor(() => expect(screen.getByText("Total Bookings").nextElementSibling).toHaveTextContent("3"));
    expect(screen.getByText("Total Bookings").nextElementSibling).toHaveTextContent("3");
    expect(screen.getByText("Upcoming Bookings").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Confirmed").nextElementSibling).toHaveTextContent("2");
    expect(screen.getByText("Cancelled").nextElementSibling).toHaveTextContent("1");
  });

  it("shows event loading, empty, and recoverable error states", async () => {
    let resolveEvents!: (value: EventPage) => void;
    mocks.list.mockReturnValueOnce(new Promise((resolve) => { resolveEvents = resolve; }));
    renderDashboard();
    expect(screen.getAllByLabelText("Loading event")).toHaveLength(4);
    resolveEvents(eventPage([]));
    expect(await screen.findByText("No upcoming events right now")).toBeInTheDocument();

    mocks.list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(eventPage());
    renderDashboard();
    expect(await screen.findByRole("alert")).toHaveTextContent("Events are temporarily unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(3));
    expect(await screen.findByRole("heading", { name: "Jazz Under the Stars" })).toBeInTheDocument();
  });

  it("calls the existing logout action", async () => {
    renderDashboard();
    fireEvent.click(screen.getAllByRole("button", { name: "Log out" })[0]);
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
  });
});
