import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ ticket: vi.fn(), toDataURL: vi.fn() }));
vi.mock("../../services/bookingService", () => ({ bookingService: { ticket: mocks.ticket } }));
vi.mock("../../services/authService", () => ({ getErrorMessage: (error: unknown) => (error as { message?: string })?.message ?? "Ticket unavailable" }));
vi.mock("qrcode", () => ({ default: { toDataURL: mocks.toDataURL } }));
import BookingTicket from "./BookingTicket";

const response = { available: true, status: "VALID", token: "secure-single-booking-token-1234567890123456789", booking: { id: "b-1", reference: "ES-TICKET-1", status: "CONFIRMED", ticketQuantity: 3, totalMinor: 3600, currency: "INR", bookedAt: "2026-12-13T12:00:00.000Z" }, event: { id: "e-1", title: "Winter Music", startsAt: "2027-01-20T10:00:00.000Z", endsAt: "2027-01-20T14:00:00.000Z", venue: { name: "City Hall", address: "1 Main Street", city: "Pune", country: "India" } }, checkedAt: null };

describe("customer booking QR ticket", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.ticket.mockResolvedValue(response); mocks.toDataURL.mockResolvedValue("data:image/png;base64,qr-image"); });
  it("renders one booking QR with ticket details and download and print actions", async () => {
    const print = vi.fn(); vi.stubGlobal("print", print);
    render(<BookingTicket bookingId="b-1" reference="ES-TICKET-1" customerName="Maya Patel" customerEmail="maya@example.test" />);
    expect(await screen.findByRole("img", { name: "QR ticket for booking ES-TICKET-1" })).toHaveAttribute("src", "data:image/png;base64,qr-image");
    expect(screen.getByText("3")).toBeInTheDocument(); expect(screen.getByText("Maya Patel")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download QR Code" })).toHaveAttribute("download", "ES-TICKET-1-ticket.png");
    fireEvent.click(screen.getByRole("button", { name: "Print Ticket" })); expect(print).toHaveBeenCalledOnce();
    expect(mocks.ticket).toHaveBeenCalledWith("b-1");
  });
  it("shows invalidated and unavailable legacy tickets without rendering a QR", async () => {
    mocks.ticket.mockResolvedValueOnce({ ...response, available: false, status: "CANCELLED", token: undefined });
    const { rerender } = render(<BookingTicket bookingId="b-1" reference="ES-TICKET-1" />);
    expect(await screen.findByText(/booking was cancelled/i)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /QR ticket/ })).not.toBeInTheDocument();
    mocks.ticket.mockResolvedValueOnce({ ...response, available: false, status: "UNAVAILABLE", token: undefined });
    rerender(<BookingTicket bookingId="legacy-booking" reference="ES-LEGACY" />);
    expect(await screen.findByText(/not available for this existing booking/i)).toBeInTheDocument();
  });
  it("does not request a new token for the booking confirmation QR", async () => {
    render(<BookingTicket bookingId="b-1" reference="ES-TICKET-1" initialToken={response.token} ticketQuantity={3} totalMinor={3600} />);
    expect(await screen.findByRole("img", { name: "QR ticket for booking ES-TICKET-1" })).toBeInTheDocument();
    expect(mocks.ticket).not.toHaveBeenCalled();
    expect(mocks.toDataURL).toHaveBeenCalledWith(response.token, expect.objectContaining({ width: 256 }));
  });
});
