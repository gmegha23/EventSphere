import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ getMine: vi.fn(), cancelMine: vi.fn(), ticket: vi.fn() }));
vi.mock("../../services/bookingService", () => ({ bookingService: { getMine: mocks.getMine, cancelMine: mocks.cancelMine, ticket: mocks.ticket } }));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,fixture") } }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "customer-1", name: "Maya Patel", role: "CUSTOMER" }, logout: vi.fn() }) }));
vi.mock("../../services/authService", () => ({ getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Booking unavailable" }));
import BookingDetailsPage from "./BookingDetailsPage";

const booking = { id: "booking-123", reference: "ES-REFERENCE-123", status: "CONFIRMED", subtotalMinor: 150000, discountMinor: 0, taxMinor: 0, totalMinor: 150000, totalPrice: 1500, currency: "INR", bookedAt: "2026-12-01T10:00:00.000Z", event: { id: "event-1", title: "Jazz Under the Stars", description: "An outdoor music evening", bannerUrl: "https://example.test/banner.jpg", startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z", category: "Music", venue: { name: "Riverside Hall", address: "42 River Road", city: "Pune", country: "India" } }, tickets: [{ id: "item-1", ticketName: "General Admission", quantity: 2, unitPriceMinor: 75000, totalPriceMinor: 150000, currency: "INR", seatId: null }] };
function renderPage() { return render(<MemoryRouter initialEntries={["/customer/bookings/booking-123"]}><Routes><Route path="/customer/bookings/:bookingId" element={<BookingDetailsPage/>}/></Routes></MemoryRouter>); }

describe("customer booking details", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.getMine.mockResolvedValue(booking); mocks.cancelMine.mockResolvedValue({ status: "CANCELLED" }); mocks.ticket.mockResolvedValue({ available: false, status: "UNAVAILABLE", booking: { id: "booking-123", reference: "ES-REFERENCE-123", status: "CONFIRMED", ticketQuantity: 2, totalMinor: 150000, currency: "INR", bookedAt: "" }, event: null, checkedAt: null }); });
  it("loads full details for the selected booking", async () => {
    renderPage();
    expect(await screen.findAllByRole("heading", { name: "Jazz Under the Stars" })).toHaveLength(2);
    expect(mocks.getMine).toHaveBeenCalledWith("booking-123");
    expect(screen.getAllByText("ES-REFERENCE-123")).toHaveLength(2);
    expect(screen.getByText("General Admission")).toBeInTheDocument();
    expect(screen.getByText("2 × ₹750.00")).toBeInTheDocument();
    expect(screen.getByText(/Riverside Hall/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Bookings" })).toHaveAttribute("href", "/customer/bookings");
  });
  it("shows loading and an ownership-safe not-found state", async () => {
    mocks.getMine.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderPage();
    expect(screen.getByRole("status", { name: "Loading booking details" })).toBeInTheDocument();
    loading.unmount();
    mocks.getMine.mockRejectedValueOnce({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Booking not found" })).toBeInTheDocument();
    expect(screen.getByText(/may not belong to your account/i)).toBeInTheDocument();
  });
  it("retries API errors", async () => {
    mocks.getMine.mockRejectedValueOnce(new Error("Booking API offline")).mockResolvedValueOnce(booking);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Booking API offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findAllByRole("heading", { name: "Jazz Under the Stars" })).toHaveLength(2);
  });
  it("cancels an upcoming confirmed booking and refreshes status", async () => {
    mocks.getMine.mockReset().mockResolvedValueOnce(booking).mockResolvedValueOnce({ ...booking, status: "CANCELLED" });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel Booking" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("2 tickets");
    fireEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Booking ES-REFERENCE-123 was cancelled");
    expect(mocks.cancelMine).toHaveBeenCalledWith("booking-123");
    expect(await screen.findByText("CANCELLED")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel Booking" })).not.toBeInTheDocument();
  });
});
