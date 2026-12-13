import { api } from "./authService";

export interface BookingConfirmation {
  id: string;
  reference: string;
  status: "CONFIRMED";
  ticketQuantity: number;
  ticketToken: string;
  totalPriceMinor: number;
  totalPrice: number;
  currency: string;
  bookedAt: string;
  event: { id: string; title: string; bannerUrl: string; startsAt: string; venue: { name: string; address: string; city: string; country: string } };
}

export interface CustomerTicket {
  available: boolean;
  status: "VALID" | "CHECKED_IN" | "CANCELLED" | "UNAVAILABLE";
  token?: string;
  booking: { id: string; reference: string; status: string; ticketQuantity: number; totalMinor: number; currency: string; bookedAt: string };
  event: null | { id: string; title: string; startsAt: string; endsAt: string; venue: null | { name: string; address: string; city: string; country: string } };
  checkedAt: string | null;
}

export interface CustomerBooking {
  id: string;
  reference: string;
  status: string;
  ticketStatus?: "VALID" | "CHECKED_IN" | "REVOKED";
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  totalPrice: number;
  currency: string;
  bookedAt: string;
  event: null | {
    id: string; title: string; description: string; bannerUrl: string; startsAt: string; endsAt: string;
    category: string; venue: { name: string; address: string; city: string; country: string };
  };
  tickets: Array<{ id: string; ticketName: string; quantity: number; unitPriceMinor: number; totalPriceMinor: number; currency: string; seatId: string | null }>;
}

export const bookingService = {
  async create(eventId: string, ticketQuantity: number): Promise<BookingConfirmation> {
    return (await api.post<{ data: BookingConfirmation }>("/bookings", { eventId, ticketQuantity })).data.data;
  },
  async listMine(): Promise<CustomerBooking[]> {
    return (await api.get<{ data: CustomerBooking[] }>("/bookings/me")).data.data;
  },
  async getMine(bookingId: string): Promise<CustomerBooking> {
    return (await api.get<{ data: CustomerBooking }>(`/bookings/${encodeURIComponent(bookingId)}`)).data.data;
  },
  async ticket(bookingId: string): Promise<CustomerTicket> {
    return (await api.get<{ data: CustomerTicket }>(`/bookings/${encodeURIComponent(bookingId)}/ticket`)).data.data;
  },
  async cancelMine(bookingId: string): Promise<{ id: string; status: "CANCELLED"; quantity: number }> {
    return (await api.post<{ data: { id: string; status: "CANCELLED"; quantity: number } }>(`/bookings/${encodeURIComponent(bookingId)}/cancel`)).data.data;
  },
};
