import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), get: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/eventService", () => ({ eventService: { get: mocks.get }, eventError: () => "The event service is temporarily unavailable." }));
import CustomerEventDetailsPage from "./CustomerEventDetailsPage";

const event = {
  id: "event-42", code: "SHOW-42", title: "Jazz Under the Stars", description: "An outdoor music evening.\nDoors open at 6 PM.", bannerUrl: "https://example.test/jazz.jpg",
  startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z", status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", featured: true,
  category: "Music", categoryId: "category-music", venue: { id: "venue-1", name: "Riverside Hall", address: "42 River Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
  city: "Pune", address: "42 River Road", ticketPrice: 750, ticketPriceMinor: 75000, capacity: 100, totalSeats: 100,
  availableSeats: 64, reservedSeats: 10, soldSeats: 26, isPast: false, isSoldOut: false,
};
function renderPage() {
  return render(<MemoryRouter initialEntries={["/events/event-42"]}><Routes><Route path="/events/:id" element={<CustomerEventDetailsPage />} /></Routes></MemoryRouter>);
}

describe("customer event details", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "customer-1", name: "Maya Patel", role: "CUSTOMER" }, logout: vi.fn() });
    mocks.get.mockResolvedValue(event);
  });

  it("loads and renders the selected published upcoming event", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Jazz Under the Stars" })).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith("event-42");
    expect(screen.getByRole("img", { name: "Jazz Under the Stars event banner" })).toHaveAttribute("src", event.bannerUrl);
    expect(screen.getByText("Music")).toBeInTheDocument();
    expect(screen.getByText(/An outdoor music evening/)).toBeInTheDocument();
    expect(screen.getByText("Riverside Hall")).toBeInTheDocument();
    expect(screen.getByText("Pune")).toBeInTheDocument();
    expect(screen.getByText("42 River Road")).toBeInTheDocument();
    expect(screen.getAllByText(/750\.00/)).toHaveLength(3);
    expect(screen.getByText("64")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to explore events/i })).toHaveAttribute("href", "/events");
  });

  it("links eligible tickets to the booking route", async () => {
    renderPage();
    const button = await screen.findByRole("link", { name: "Book Tickets" });
    expect(button).toHaveAttribute("href", "/events/event-42/book");
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("shows Sold Out and keeps the action disabled when no seats remain", async () => {
    mocks.get.mockResolvedValueOnce({ ...event, availableSeats: 0, isSoldOut: true });
    renderPage();
    expect(await screen.findByRole("button", { name: "Sold Out" })).toBeDisabled();
    expect(screen.getAllByText("Sold Out").length).toBeGreaterThan(0);
  });

  it("shows a loading state while event details are being fetched", () => {
    mocks.get.mockReturnValueOnce(new Promise(() => undefined));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading event details" })).toBeInTheDocument();
  });

  it("shows not found for missing events and for events that are not approved, published upcoming events", async () => {
    mocks.get.mockRejectedValueOnce({ response: { status: 404 } });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Event not found" })).toBeInTheDocument();
    expect(screen.queryByText("Jazz Under the Stars")).not.toBeInTheDocument();

    mocks.get.mockResolvedValueOnce({ ...event, status: "DRAFT", approvalStatus: "DRAFT", publicationStatus: "UNPUBLISHED" });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Event not found" })).toBeInTheDocument();
    expect(screen.queryByText("Jazz Under the Stars")).not.toBeInTheDocument();
  });

  it("shows API errors and retries the event request", async () => {
    mocks.get.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce(event);
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("The event service is temporarily unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("heading", { name: "Jazz Under the Stars" })).toBeInTheDocument();
  });
});

