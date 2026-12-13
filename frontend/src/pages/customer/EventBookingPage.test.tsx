import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn() }));
vi.mock("../../services/eventService", () => ({ eventService: { get: mocks.get }, eventError: () => "Event API unavailable." }));
vi.mock("../../services/bookingService", () => ({ bookingService: { create: mocks.create } }));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,fixture") } }));
vi.mock("../../services/authService", () => ({ getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Booking failed" }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "customer-1", name: "Maya Patel", role: "CUSTOMER" }, logout: vi.fn() }) }));
import EventBookingPage from "./EventBookingPage";

const event = {
  id: "event-42", code: "SHOW-42", title: "Jazz Under the Stars", description: "Outdoor music evening", bannerUrl: "https://example.test/jazz.jpg",
  startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z", status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", featured: true,
  category: "Music", categoryId: "category-music", venue: { id: "venue-1", name: "Riverside Hall", address: "42 River Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
  city: "Pune", address: "42 River Road", ticketPrice: 750, ticketPriceMinor: 75000, capacity: 100, totalSeats: 100,
  availableSeats: 4, reservedSeats: 10, soldSeats: 86, isPast: false, isSoldOut: false,
};
function renderPage() { return render(<MemoryRouter initialEntries={["/events/event-42/book"]}><Routes><Route path="/events/:id/book" element={<EventBookingPage/>}/></Routes></MemoryRouter>); }

describe("customer event booking", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue(event); });
  it("loads event details, calculates quantity totals and confirms with backend data", async () => {
    mocks.create.mockResolvedValue({ id: "booking-db-id", reference: "ES-ACTUAL-REF", status: "CONFIRMED", ticketToken: "secure-test-ticket-token-12345678901234567890", ticketQuantity: 2, totalPriceMinor: 150000, totalPrice: 1500, currency: "INR", bookedAt: "2026-12-12T10:00:00Z", event: { id: event.id, title: event.title, bannerUrl: event.bannerUrl, startsAt: event.startsAt, venue: { name: "Riverside Hall", city: "Pune" } } });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Jazz Under the Stars" })).toBeInTheDocument();
    expect(screen.getByText((_, node) => node?.tagName === "SPAN" && node.textContent?.includes("750.00") === true && node.textContent.includes("1"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(screen.getByText((_, node) => node?.tagName === "SPAN" && node.textContent?.includes("750.00") === true && node.textContent.includes("2"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm Booking" }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith("event-42", 2));
    expect(await screen.findByRole("heading", { name: "Youâ€™re going to Jazz Under the Stars" })).toBeInTheDocument();
    expect(screen.getAllByText("ES-ACTUAL-REF")).toHaveLength(2);
    expect(screen.getByText(/booking-db-id/)).toBeInTheDocument();
  });
  it("caps quantity at available inventory and shows API errors without fake confirmation", async () => {
    mocks.create.mockRejectedValue(new Error("Not enough seats are available for this event"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "Book tickets" })).toBeInTheDocument();
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(screen.getByLabelText("Ticket quantity")).toHaveTextContent("4");
    fireEvent.click(screen.getByRole("button", { name: "Confirm Booking" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Not enough seats are available");
    expect(screen.queryByText("Booking confirmed")).not.toBeInTheDocument();
  });
  it("shows loading, unavailable, and sold-out states", async () => {
    mocks.get.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderPage();
    expect(screen.getByRole("status", { name: "Loading booking details" })).toBeInTheDocument();
    loading.unmount();
    mocks.get.mockResolvedValueOnce({ ...event, availableSeats: 0, isSoldOut: true });
    renderPage();
    expect(await screen.findByRole("button", { name: "Sold Out" })).toBeDisabled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
