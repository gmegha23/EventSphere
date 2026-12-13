import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { EventCard } from "../../components/events/EventCard";
import type { EventRecord } from "../../services/eventService";

const event: EventRecord = {
  id: "event-1", code: "LIVE-1", title: "Summer Lights", description: "An outdoor concert", bannerUrl: "", startsAt: "2027-08-14T18:00:00.000Z", endsAt: "2027-08-14T21:00:00.000Z",
  status: "APPROVED", featured: true, category: "Music", categoryId: "category-1", venue: { id: "venue-1", name: "Riverside Park", address: "1 River Road", city: "Bengaluru", country: "India", timezone: "Asia/Kolkata" },
  city: "Bengaluru", address: "1 River Road", ticketPrice: 899, ticketPriceMinor: 89900, capacity: 200, totalSeats: 200, availableSeats: 80, reservedSeats: 20, soldSeats: 100, isPast: false, isSoldOut: false,
};

describe("event discovery cards", () => {
  it("shows event details and sends a guest through login with the selected event preserved", () => {
    render(<MemoryRouter><EventCard event={event} /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Summer Lights" })).toBeInTheDocument();
    expect(screen.getByText("80 seats left")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Details" })).toHaveAttribute("href", "/login?returnTo=%2Fevents%2Fevent-1");
    expect(screen.getByText("Music")).toBeInTheDocument();
  });

  it("lets an authenticated customer open the event details route directly", () => {
    render(<MemoryRouter><EventCard event={event} isAuthenticated /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "View Details" })).toHaveAttribute("href", "/events/event-1");
  });

  it("does not show internal publication or inventory status badges", () => {
    render(<MemoryRouter><EventCard event={{ ...event, availableSeats: 0, isSoldOut: true }} /></MemoryRouter>);
    expect(screen.queryByText("APPROVED")).not.toBeInTheDocument();
    expect(screen.queryByText("PUBLISHED")).not.toBeInTheDocument();
  });
});
