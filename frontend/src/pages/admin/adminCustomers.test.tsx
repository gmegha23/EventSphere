import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), customers: vi.fn(), customer: vi.fn(), setCustomerSuspended: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: mocks.useAuth }));
vi.mock("../../services/workflowService", () => ({ workflowApi: { customers: mocks.customers, customer: mocks.customer, setCustomerSuspended: mocks.setCustomerSuspended } }));

import AdminCustomersPage from "./AdminCustomersPage";
import AdminCustomerDetailsPage from "./AdminCustomerDetailsPage";
import type { AdminCustomer, AdminCustomerDetails } from "../../services/workflowService";

const activeCustomer: AdminCustomer = { id: "customer-1", name: "Maya Patel", email: "maya@example.test", registeredAt: "2026-01-02T10:00:00.000Z", accountStatus: "ACTIVE", isBlocked: false, totalBookings: 2 };
const suspendedCustomer: AdminCustomer = { ...activeCustomer, accountStatus: "SUSPENDED", isBlocked: true };
const details = (customer = activeCustomer): AdminCustomerDetails => ({
  customer, bookingSummary: { totalBookings: 2, confirmedBookings: 1, cancelledBookings: 1 },
  bookingHistory: [{ id: "booking-1", reference: "ES-BOOKING-1", status: "CONFIRMED", ticketQuantity: 2, totalMinor: 20000, currency: "INR", bookedAt: "2026-02-10T10:00:00.000Z", event: { id: "event-1", title: "Music Night", startsAt: "2027-02-10T10:00:00.000Z", venue: { name: "Riverside Hall", city: "Pune" } } }],
  pagination: { page: 1, limit: 10, total: 2, pages: 1 },
});
const response = (data: AdminCustomer[], total = data.length, pages = 1, page = 1) => ({ data, pagination: { page, limit: 20, total, pages } });

function renderList() { return render(<MemoryRouter initialEntries={["/admin/customers"]}><Routes><Route path="/admin/customers" element={<AdminCustomersPage />} /></Routes></MemoryRouter>); }
function renderDetails() { return render(<MemoryRouter initialEntries={["/admin/customers/customer-1"]}><Routes><Route path="/admin/customers/:customerId" element={<AdminCustomerDetailsPage />} /></Routes></MemoryRouter>); }

describe("Admin customer management", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.useAuth.mockReturnValue({ user: { id: "admin-1", name: "Admin User", role: "ADMIN" }, logout: vi.fn() });
    mocks.customers.mockResolvedValue(response([activeCustomer]));
    mocks.customer.mockResolvedValue(details());
    mocks.setCustomerSuspended.mockResolvedValue(suspendedCustomer);
  });

  it("renders customer list fields and keeps customer navigation inside Admin", async () => {
    renderList();
    expect(await screen.findByText("Maya Patel")).toBeInTheDocument();
    expect(screen.getByText("maya@example.test")).toBeInTheDocument();
    expect(screen.getByText("ACTIVE")).toBeInTheDocument();
    expect(screen.getByText("2", { selector: "td" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View customer" })).toHaveAttribute("href", "/admin/customers/customer-1");
    expect(screen.getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
  });

  it("applies name/email and status filters together and paginates", async () => {
    mocks.customers.mockResolvedValueOnce(response([activeCustomer], 21, 2)).mockResolvedValueOnce(response([suspendedCustomer], 1, 1));
    renderList();
    await screen.findByText("Maya Patel");
    fireEvent.change(screen.getByLabelText("Search customers"), { target: { value: "maya@example.test" } });
    fireEvent.change(screen.getByLabelText("Account status"), { target: { value: "SUSPENDED" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(mocks.customers).toHaveBeenLastCalledWith({ q: "maya@example.test", status: "SUSPENDED", page: 1, limit: 20 }));
    expect(await screen.findByText("SUSPENDED")).toBeInTheDocument();
  });

  it("shows loading, empty and retryable error states", async () => {
    mocks.customers.mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderList();
    expect(screen.getByRole("status", { name: "Loading customers" })).toBeInTheDocument();
    loading.unmount();

    mocks.customers.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(response([]));
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No customers found")).toBeInTheDocument();
  });

  it("shows customer details and asks for confirmation before suspension", async () => {
    mocks.customer.mockResolvedValueOnce(details()).mockResolvedValueOnce(details(suspendedCustomer));
    renderDetails();
    expect(await screen.findByRole("heading", { name: "Maya Patel" })).toBeInTheDocument();
    expect(screen.getByText("Confirmed").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Cancelled").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText(/ES-BOOKING-1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suspend customer" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Their 2 booking records will be kept.");
    fireEvent.click(screen.getByRole("button", { name: "Confirm suspension" }));
    await waitFor(() => expect(mocks.setCustomerSuspended).toHaveBeenCalledWith("customer-1", true));
    expect(await screen.findByText("Customer account suspended. Existing bookings were preserved.")).toBeInTheDocument();
    expect(await screen.findByText("SUSPENDED")).toBeInTheDocument();
  });

  it("shows loading and retryable errors on the customer details page", async () => {
    mocks.customer.mockRejectedValueOnce(new Error("details unavailable")).mockResolvedValueOnce(details());
    renderDetails();
    expect(await screen.findByRole("alert")).toHaveTextContent("details unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Maya Patel" })).toBeInTheDocument();
  });
});
