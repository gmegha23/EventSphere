import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
import CustomerHeader from "./CustomerHeader";

function renderAt(path: string) { return render(<MemoryRouter initialEntries={[path]}><CustomerHeader/></MemoryRouter>); }

describe("shared customer header", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("places My Bookings after Explore Events and highlights booking details", () => {
    mocks.useAuth.mockReturnValue({ user: { id: "customer-1", name: "Maya Patel", role: "CUSTOMER" }, logout: vi.fn() });
    renderAt("/customer/bookings/booking-123");
    const navigation = screen.getByRole("navigation", { name: "Customer navigation" });
    const links = within(navigation).getAllByRole("link");
    const labels = links.map((link) => link.textContent?.replace("Sphere", "Sphere"));
    expect(labels.indexOf("Explore Events")).toBeLessThan(labels.indexOf("My Bookings"));
    expect(within(navigation).getByRole("link", { name: "My Bookings" })).toHaveAttribute("aria-current", "page");
    expect(within(navigation).getByText("Maya Patel")).toBeInTheDocument();
    expect(navigation.className).toContain("flex-wrap");
  });
  it("does not render customer navigation for Admin or Organizer accounts", () => {
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", name: "Admin", role: "ADMIN" }, logout: vi.fn() });
    const { rerender } = renderAt("/events");
    expect(screen.queryByRole("navigation", { name: "Customer navigation" })).not.toBeInTheDocument();
    mocks.useAuth.mockReturnValue({ user: { id: "organizer-1", name: "Organizer", role: "ORGANIZER" }, logout: vi.fn() });
    rerender(<MemoryRouter initialEntries={["/events"]}><CustomerHeader/></MemoryRouter>);
    expect(screen.queryByRole("navigation", { name: "Customer navigation" })).not.toBeInTheDocument();
  });
});
