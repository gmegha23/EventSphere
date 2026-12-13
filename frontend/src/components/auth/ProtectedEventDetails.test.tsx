import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../pages/events/CustomerEventDetailsPage", () => ({ default: () => <h1>Event details</h1> }));
import ProtectedEventDetails from "./ProtectedEventDetails";

function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }
function renderRoute(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/events/:id" element={<><ProtectedEventDetails /><Location /></>} /><Route path="/login" element={<><h1>Sign in</h1><Location /></>} /></Routes></MemoryRouter>);
}

describe("protected event details route", () => {
  it("sends a guest to login while preserving the selected event route", () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false });
    renderRoute("/events/event-123");
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login?returnTo=%2Fevents%2Fevent-123");
    expect(screen.queryByRole("heading", { name: "Event details" })).not.toBeInTheDocument();
  });

  it("allows an authenticated customer to open event details", () => {
    mocks.useAuth.mockReturnValue({ user: { role: "CUSTOMER" }, loading: false });
    renderRoute("/events/event-123");
    expect(screen.getByRole("heading", { name: "Event details" })).toBeInTheDocument();
  });
});
