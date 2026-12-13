import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), logout: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
import CustomerLayout from "./CustomerLayout";

describe("Customer workspace layout", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.useAuth.mockReturnValue({ user: { name: "Maya Patel", role: "CUSTOMER" }, logout: mocks.logout }); });

  it("renders only customer workspace links and highlights booking detail navigation", () => {
    render(<MemoryRouter initialEntries={["/customer/bookings/booking-1"]}><Routes><Route path="/customer" element={<CustomerLayout />}><Route path="bookings/:bookingId" element={<h1>Booking record</h1>} /></Route></Routes></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Booking record" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/customer/dashboard");
    expect(screen.getByRole("link", { name: "Explore Events" })).toHaveAttribute("href", "/events");
    expect(screen.getByRole("link", { name: "My Bookings" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "My Profile" })).toHaveAttribute("href", "/customer/profile");
    expect(screen.queryByText("Organizer")).not.toBeInTheDocument();
  });

  it("opens responsive mobile navigation and exposes logout", () => {
    render(<MemoryRouter initialEntries={["/customer/dashboard"]}><Routes><Route path="/customer" element={<CustomerLayout />}><Route path="dashboard" element={<h1>Customer overview</h1>} /></Route></Routes></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Toggle customer navigation" }));
    expect(screen.getAllByRole("navigation", { name: "Customer navigation" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Log out" }).length).toBeGreaterThan(0);
  });
});
