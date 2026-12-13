import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), list: vi.fn(), categories: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/eventService", () => ({
  eventService: { list: mocks.list, categories: mocks.categories },
  eventError: () => "Events are temporarily unavailable.",
}));
import HomePage from "./HomePage";

function RouteLocation() { const location = useLocation(); return <output data-testid="route-location">{location.pathname}{location.search}</output>; }

describe("public homepage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: null });
    mocks.categories.mockResolvedValue([{ id: "category-music", slug: "music", name: "Music", eventCount: 3 }]);
    mocks.list.mockResolvedValue({ data: [], pagination: { page: 1, limit: 6, total: 0, pages: 0 } });
  });

  it("renders the compact discovery sections and real empty state without sample events", async () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /discover events/i })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Explore Categories" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeInTheDocument();
    expect(await screen.findByText(/no upcoming events just yet/i)).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith({ limit: 6, sort: "upcoming" });
    expect(screen.getAllByRole("link", { name: /become an organizer/i })[0]).toHaveAttribute("href", "/organizer/register");
    expect(screen.getAllByRole("link", { name: "Sign In" })[0]).toHaveAttribute("href", "/login");
    expect(screen.getAllByRole("link", { name: "Register" })[0]).toHaveAttribute("href", "/register");
    expect(screen.getAllByRole("link", { name: "Home" })[0]).toHaveAttribute("href", "/");
    expect(screen.getAllByRole("link", { name: "Explore Events" })[0]).toHaveAttribute("href", "/events");
  });

  it("shows API event cards to guests and keeps sign-in available", async () => {
    mocks.list.mockResolvedValueOnce({ data: [{ id: "event-123", title: "Jazz by the Lake", bannerUrl: "https://example.test/banner.jpg", category: "Music", startsAt: "2027-08-14T18:00:00.000Z", venue: { name: "Lake Hall" }, city: "Pune", ticketPrice: 500, availableSeats: 20 }], pagination: { page: 1, limit: 6, total: 1, pages: 1 } });
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Jazz by the Lake" })).toBeInTheDocument();
    expect(screen.getAllByText("Music").length).toBeGreaterThan(1);
    expect(screen.getByRole("link", { name: "View Details" })).toHaveAttribute("href", "/login?returnTo=%2Fevents%2Fevent-123");
    expect(screen.getAllByRole("link", { name: "Sign In" })[0]).toHaveAttribute("href", "/login");
  });

  it("routes event, city and category search into the existing Explore page filters", async () => {
    render(<MemoryRouter><HomePage /><RouteLocation /></MemoryRouter>);
    fireEvent.change(screen.getByRole("textbox", { name: "Search event name" }), { target: { value: "Jazz night" } });
    fireEvent.change(screen.getByRole("textbox", { name: "City or location" }), { target: { value: "Bengaluru" } });
    await screen.findByRole("option", { name: "Music" });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose category" }), { target: { value: "category-music" } });
    fireEvent.click(screen.getByRole("button", { name: "Search events" }));
    await waitFor(() => expect(screen.getByTestId("route-location").textContent).toBe("/events?q=Jazz+night&city=Bengaluru&categoryId=category-music"));
  });

  it("opens each public navigation destination without routing visitors to a dashboard", async () => {
    render(<MemoryRouter initialEntries={["/"]}><Routes>
      <Route path="/" element={<><HomePage /><RouteLocation /></>} />
      <Route path="/events" element={<h1>Public events</h1>} />
      <Route path="/login" element={<h1>Sign in page</h1>} />
      <Route path="/register" element={<h1>Customer registration page</h1>} />
      <Route path="/organizer/register" element={<h1>Organizer registration page</h1>} />
      <Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} />
      <Route path="/organizer/dashboard" element={<h1>Organizer dashboard</h1>} />
      <Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} />
    </Routes></MemoryRouter>);
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(screen.getByTestId("route-location")).toHaveTextContent("/");
    fireEvent.click(screen.getAllByRole("link", { name: "Explore Events" })[0]);
    expect(await screen.findByRole("heading", { name: "Public events" })).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter initialEntries={["/"]}><Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<h1>Sign in page</h1>} />
      <Route path="/register" element={<h1>Customer registration page</h1>} />
      <Route path="/organizer/register" element={<h1>Organizer registration page</h1>} />
      <Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} />
    </Routes></MemoryRouter>);
    fireEvent.click(screen.getAllByRole("link", { name: "Sign In" })[0]);
    expect(await screen.findByRole("heading", { name: "Sign in page" })).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter initialEntries={["/"]}><Routes><Route path="/" element={<HomePage />} /><Route path="/register" element={<h1>Customer registration page</h1>} /><Route path="/organizer/register" element={<h1>Organizer registration page</h1>} /><Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} /></Routes></MemoryRouter>);
    fireEvent.click(screen.getAllByRole("link", { name: "Register" })[0]);
    expect(await screen.findByRole("heading", { name: "Customer registration page" })).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter initialEntries={["/"]}><Routes><Route path="/" element={<HomePage />} /><Route path="/organizer/register" element={<h1>Organizer registration page</h1>} /><Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} /></Routes></MemoryRouter>);
    fireEvent.click(screen.getAllByRole("link", { name: "Become an Organizer" })[0]);
    expect(await screen.findByRole("heading", { name: "Organizer registration page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Admin dashboard" })).not.toBeInTheDocument();
  });

  it("shows a role-appropriate dashboard link for authenticated visitors", () => {
    mocks.useAuth.mockReturnValue({ user: { name: "Asha Organizer", role: "ORGANIZER" } });
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect(screen.getByText("Asha Organizer")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Organizer dashboard" })).toHaveAttribute("href", "/organizer/dashboard");
    expect(screen.getByRole("navigation", { name: "Main navigation" }).querySelector('a[href="/organizer/dashboard"]')).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main navigation" }).querySelector('a[href="/login"]')).not.toBeInTheDocument();
  });

  it("renders an API error and retries instead of showing fabricated events", async () => {
    mocks.list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: [], pagination: { page: 1, limit: 6, total: 0, pages: 0 } });
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Events are temporarily unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  });
});
