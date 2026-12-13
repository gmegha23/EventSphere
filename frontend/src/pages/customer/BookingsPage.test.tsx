import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ listMine: vi.fn(), cancelMine: vi.fn(), ticket: vi.fn() }));
vi.mock("../../services/bookingService", () => ({ bookingService: { listMine: mocks.listMine, cancelMine: mocks.cancelMine, ticket: mocks.ticket } }));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,fixture") } }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "customer-1", name: "Maya Patel", role: "CUSTOMER" }, logout: vi.fn() }) }));
vi.mock("../../services/authService", () => ({ getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Bookings unavailable" }));
import BookingsPage from "./BookingsPage";

const common = { subtotalMinor: 75000, discountMinor: 0, taxMinor: 0, totalMinor: 75000, totalPrice: 750, currency: "INR", bookedAt: "2026-11-01T10:00:00.000Z", tickets: [{ id: "item-1", ticketName: "General Admission", quantity: 1, unitPriceMinor: 75000, totalPriceMinor: 75000, currency: "INR", seatId: null }] };
const bookings = [
  { ...common, id: "booking-upcoming", reference: "ES-UPCOMING", status: "CONFIRMED", event: { id: "event-upcoming", title: "Jazz Under the Stars", description: "Music outdoors", bannerUrl: "https://example.test/jazz.jpg", startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z", category: "Music", venue: { name: "Riverside Hall", address: "42 River Road", city: "Pune", country: "India" } } },
  { ...common, id: "booking-completed", reference: "ES-COMPLETED", status: "CONFIRMED", event: { id: "event-completed", title: "Past Film Night", description: "Classic movie", bannerUrl: "", startsAt: "2025-03-14T18:00:00.000Z", endsAt: "2025-03-14T21:00:00.000Z", category: "Film", venue: { name: "City Cinema", address: "1 Main Road", city: "Pune", country: "India" } } },
  { ...common, id: "booking-cancelled", reference: "ES-CANCELLED", status: "CANCELLED", event: { id: "event-cancelled", title: "Cancelled Play", description: "Stage show", bannerUrl: "", startsAt: "2027-10-01T18:00:00.000Z", endsAt: "2027-10-01T21:00:00.000Z", category: "Theatre", venue: { name: "Town Hall", address: "2 Main Road", city: "Pune", country: "India" } } },
];
function renderPage() { return render(<MemoryRouter><BookingsPage/></MemoryRouter>); }

describe("customer bookings list", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.listMine.mockResolvedValue(bookings); mocks.cancelMine.mockResolvedValue({ status: "CANCELLED" }); mocks.ticket.mockResolvedValue({ available: false, status: "UNAVAILABLE", booking: { id: "booking", reference: "ES", status: "CONFIRMED", ticketQuantity: 1, totalMinor: 75000, currency: "INR", bookedAt: "" }, event: null, checkedAt: null }); });

  it("renders upcoming cards by default and switches to completed and cancelled tabs", async () => {
    renderPage();
    expect(await screen.findAllByRole("heading", { name: "Jazz Under the Stars" })).toHaveLength(2);
    expect(screen.getByRole("img", { name: "Jazz Under the Stars event banner" })).toHaveAttribute("src", "https://example.test/jazz.jpg");
    expect(screen.getByText("Music")).toBeInTheDocument();
    expect(screen.getAllByText("ES-UPCOMING")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "View Ticket" })).toHaveAttribute("href", "/customer/bookings/booking-upcoming");
    expect(screen.getByRole("button", { name: "Cancel Booking" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /completed/i }));
    expect(await screen.findAllByRole("heading", { name: "Past Film Night" })).toHaveLength(2);
    expect(screen.queryAllByText("Jazz Under the Stars")).toHaveLength(0);
    fireEvent.click(screen.getByRole("tab", { name: /cancelled/i }));
    expect(await screen.findByRole("heading", { name: "Cancelled Play" })).toBeInTheDocument();
    expect(screen.getByText("CANCELLED")).toBeInTheDocument();
  });

  it("shows loading, empty, and retryable error states", async () => {
    mocks.listMine.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderPage();
    expect(screen.getByRole("status", { name: "Loading bookings" })).toBeInTheDocument();
    loading.unmount();

    mocks.listMine.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByRole("heading", { name: "No booking activity yet" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Explore Events" })[0]).toHaveAttribute("href", "/events");
  });

  it("retries a failed booking request", async () => {
    mocks.listMine.mockRejectedValueOnce(new Error("Temporary booking service issue")).mockResolvedValueOnce(bookings);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary booking service issue");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.listMine).toHaveBeenCalledTimes(2));
    expect(await screen.findAllByRole("heading", { name: "Jazz Under the Stars" })).toHaveLength(2);
  });

  it("confirms cancellation, refreshes the list, and shows the cancelled status", async () => {
    mocks.listMine.mockReset().mockResolvedValueOnce(bookings).mockResolvedValueOnce([{ ...bookings[0], status: "CANCELLED" }, ...bookings.slice(1)]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel Booking" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Jazz Under the Stars");
    expect(screen.getByRole("dialog")).toHaveTextContent("1 ticket");
    fireEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Booking ES-UPCOMING was cancelled");
    expect(mocks.cancelMine).toHaveBeenCalledWith("booking-upcoming");
    await waitFor(() => expect(mocks.listMine).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("tab", { name: /cancelled/i }));
    expect(await screen.findAllByText("CANCELLED")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Cancel Booking" })).not.toBeInTheDocument();
  });

  it("does not offer cancellation after the booking has been checked in", async () => {
    mocks.listMine.mockResolvedValueOnce([{ ...bookings[0], ticketStatus: "CHECKED_IN" }]);
    renderPage();
    expect(await screen.findByText(/Ticket status: Checked In/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel Booking" })).not.toBeInTheDocument();
  });
});
