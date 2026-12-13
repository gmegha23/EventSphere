import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AuthUser } from "../../services/authService";

const mocks = vi.hoisted(() => ({ user: null as AuthUser | null, latestUser: null as AuthUser | null, refreshUser: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user, loading: false, refreshUser: mocks.refreshUser }) }));
import { OrganizerRouteGuard } from "./OrganizerRouteGuard";

const organizer = (organizerStatus: AuthUser["organizerStatus"]): AuthUser => ({ id: "organizer-1", name: "Host", email: "host@example.test", role: "ORGANIZER", organizerStatus });

function renderAt(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/organizer/dashboard" element={<OrganizerRouteGuard><h1>Organizer status screen</h1></OrganizerRouteGuard>} />
    <Route path="/organizer/profile" element={<OrganizerRouteGuard><h1>Organizer profile</h1></OrganizerRouteGuard>} />
    <Route path="/organizer/events" element={<OrganizerRouteGuard><h1>My events</h1></OrganizerRouteGuard>} />
    <Route path="/organizer/events/new" element={<OrganizerRouteGuard><h1>Create event</h1></OrganizerRouteGuard>} />
    <Route path="/organizer/events/:id/edit" element={<OrganizerRouteGuard><h1>Edit event</h1></OrganizerRouteGuard>} />
    <Route path="/customer/dashboard" element={<h1>Customer dashboard</h1>} />
    <Route path="/admin/dashboard" element={<h1>Admin dashboard</h1>} />
    <Route path="/login" element={<h1>Login page</h1>} />
  </Routes></MemoryRouter>);
}

describe("approval-aware organizer routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = organizer("APPROVED");
    mocks.latestUser = organizer("APPROVED");
    mocks.refreshUser.mockImplementation(async () => mocks.latestUser);
  });

  it.each([
    ["/organizer/dashboard", "Organizer status screen"],
    ["/organizer/profile", "Organizer profile"],
    ["/organizer/events", "My events"],
    ["/organizer/events/new", "Create event"],
    ["/organizer/events/event-1/edit", "Edit event"],
  ])("allows an approved organizer to open %s", async (path, heading) => {
    renderAt(path);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(mocks.refreshUser).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["PENDING", "/organizer/events/new"],
    ["PENDING", "/organizer/events/event-1/edit"],
    ["PENDING", "/organizer/events"],
    ["REJECTED", "/organizer/events/new"],
    ["REJECTED", "/organizer/events/event-1/edit"],
    ["REJECTED", "/organizer/events"],
  ] as const)("redirects a %s organizer away from restricted route %s", async (status, path) => {
    mocks.user = organizer(status);
    mocks.latestUser = organizer(status);
    renderAt(path);
    expect(await screen.findByRole("heading", { name: "Organizer status screen" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /create event|edit event|my events/i })).not.toBeInTheDocument();
  });

  it("allows pending and rejected organizers to view status and profile", async () => {
    mocks.user = organizer("REJECTED");
    mocks.latestUser = organizer("REJECTED");
    const { unmount } = renderAt("/organizer/profile");
    expect(await screen.findByRole("heading", { name: "Organizer profile" })).toBeInTheDocument();
    unmount();
    renderAt("/organizer/dashboard");
    expect(await screen.findByRole("heading", { name: "Organizer status screen" })).toBeInTheDocument();
  });

  it.each([
    ["CUSTOMER", "Customer dashboard"],
    ["ADMIN", "Admin dashboard"],
  ] as const)("redirects %s users out of organizer routes", async (role, heading) => {
    mocks.user = { id: `${role.toLowerCase()}-1`, name: role, email: `${role.toLowerCase()}@example.test`, role };
    renderAt("/organizer/events");
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(mocks.refreshUser).not.toHaveBeenCalled();
  });

  it("uses the latest Mongo-backed status and can retry when status verification fails", async () => {
    mocks.user = organizer("PENDING");
    mocks.latestUser = organizer("APPROVED");
    const { unmount } = renderAt("/organizer/events/new");
    expect(await screen.findByRole("heading", { name: "Create event" })).toBeInTheDocument();
    unmount();

    mocks.refreshUser.mockRejectedValueOnce(new Error("Network unavailable"));
    renderAt("/organizer/profile");
    expect(await screen.findByRole("alert")).toHaveTextContent("verify your organizer approval status");
    mocks.refreshUser.mockResolvedValueOnce(organizer("APPROVED"));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Organizer profile" })).toBeInTheDocument();
  });
});
