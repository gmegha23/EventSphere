import { api, csrfRequestHeaders } from "./authService";
import type { EventRecord, EventInput } from "./eventService";

export interface OrganizerRequest { id: string; name: string; email: string; organizationName: string; website: string; bio: string; status: string; rejectionReason: string; registeredAt: string; }
export interface OrganizerProfile { name: string; email: string; organizationName: string; about: string; website: string; status: string; approvedAt?: string; rejectedAt?: string; rejectionReason: string; registeredAt: string; }
export interface OrganizerEventPerformance { eventId: string; title: string; startsAt: string; totalSeats: number; availableSeats: number; publicationStatus: string; totalBookings: number; confirmedBookings: number; cancelledBookings: number; ticketsSold: number; confirmedRevenueMinor: number; }
export interface OrganizerBookingTrend { month: string; confirmedBookings: number; cancelledBookings: number; confirmedRevenueMinor: number; }
export interface OrganizerDashboardMetrics { totalEvents: number; publishedEvents: number; totalBookings: number; confirmedBookings: number; cancelledBookings: number; confirmedRevenueMinor: number; bookingTrend: OrganizerBookingTrend[]; recentBookings: OrganizerBooking[]; upcomingEvents: EventRecord[]; eventPerformance: OrganizerEventPerformance[]; }
export interface OrganizerBooking { id: string; reference: string; status: "CONFIRMED" | "CANCELLED"; customer: { name: string; email: string }; event: { id: string; title: string }; ticketQuantity: number; totalMinor: number; currency: string; bookedAt: string; }
export interface OrganizerTicketSummary { totalTicketsSold: number; totalBookings: number; ticketsCheckedIn: number; ticketsNotCheckedIn: number; cancelledBookings: number; }
export interface OrganizerCheckIn { id: string; reference: string; customer: { name: string; email: string }; event: { title: string }; ticketQuantity: number; checkedAt: string | null; checkedInBy: string | null; }
export interface TicketVerification { result: "VALID"; status: "CHECKED_IN"; checkedAt: string; booking: { id: string; reference: string; ticketQuantity: number; totalMinor: number; currency: string }; customer: { name: string; email: string }; event: { id: string; title: string; startsAt: string; venue: { name: string; address: string; city: string; country: string } | null }; organizer: { organizationName: string }; }
export interface OrganizerBookingsResponse { data: OrganizerBooking[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface AdminCustomer { id: string; name: string; email: string; registeredAt: string; accountStatus: "ACTIVE" | "SUSPENDED"; isBlocked: boolean; totalBookings: number; }
export interface AdminCustomerBooking { id: string; reference: string; status: string; ticketQuantity: number; totalMinor: number; currency: string; bookedAt: string; event: null | { id: string; title: string; startsAt?: string; endsAt?: string; venue: { name: string; city: string } }; }
export interface AdminCustomerDetails { customer: AdminCustomer; bookingSummary: { totalBookings: number; confirmedBookings: number; cancelledBookings: number }; bookingHistory: AdminCustomerBooking[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface AdminCustomersResponse { data: AdminCustomer[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface AdminBookingSummary { totalBookings: number; confirmedBookings: number; cancelledBookings: number; confirmedRevenueMinor: number; }
export interface AdminDashboardSummary {
  reportingPeriod: { from: string; to: string };
  lifetime: AdminBookingSummary & {
    totalCustomers: number; totalOrganizers: number; pendingOrganizerApplications: number; approvedOrganizers: number;
    totalEvents: number; publishedEvents: number; pendingEventReviews: number;
  };
  period: AdminBookingSummary & {
    newCustomers: number; newOrganizerApplications: number; newEvents: number; publishedEvents: number;
    pendingSubmissions: number; approvedEvents: number; rejectedEvents: number;
  };
  analytics: {
    monthlyBookings: Array<{ month: string; totalBookings: number; confirmedBookings: number; cancelledBookings: number; confirmedRevenueMinor: number }>;
    bookingStatusDistribution: Array<{ status: AdminBooking["status"]; bookings: number }>;
    eventCategoryDistribution: Array<{ category: string; bookings: number }>;
    topEventsByTickets: Array<{ eventId: string; title: string; ticketQuantity: number; confirmedBookings: number; confirmedRevenueMinor: number }>;
    topOrganizersByRevenue: Array<{ organizerId: string; name: string; organizationName?: string; confirmedRevenueMinor: number; confirmedBookings: number }>;
  };
  recentActivity: Array<{ id: string; type: "BOOKING" | "CUSTOMER_REGISTERED" | "ORGANIZER_REGISTERED" | "EVENT_SUBMITTED" | "EVENT_APPROVED" | "EVENT_REJECTED" | "BOOKING_CANCELLED"; title: string; description: string; occurredAt?: string; status?: string }>;
}
export interface AdminBooking {
  id: string; reference: string; status: "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  customer: { id: string; name: string; email: string };
  event: { id: string; title: string; venue: string; city: string };
  organizer: { id: string; name: string; email: string; organizationName: string };
  ticketQuantity: number; totalMinor: number; currency: string; bookedAt: string;
}
export interface AdminBookingsResponse { data: AdminBooking[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface AdminReportPage<T> { data: T[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface AdminEventReportRow { id: string; title: string; category: string; organizerName: string; startsAt: string; venue: string; city: string; capacity: number; availableSeats: number; ticketsSold: number; confirmedBookings: number; cancelledBookings: number; confirmedRevenueMinor: number; }
export interface AdminOrganizerReportRow { id: string; name: string; organizationName: string; status: "PENDING" | "APPROVED" | "REJECTED"; totalEvents: number; publishedEvents: number; confirmedBookings: number; confirmedRevenueMinor: number; }
export interface AdminRevenueReport { reportingPeriod: { from: string; to: string }; grossConfirmedBookingAmountMinor: number; monthlyRevenue: Array<{ month: string; confirmedRevenueMinor: number }>; bookingStatusDistribution: Array<{ status: string; bookings: number }>; revenueByEvent: Array<{ eventId: string; title: string; confirmedRevenueMinor: number; confirmedBookings: number }>; revenueByOrganizer: Array<{ organizerId: string; name: string; organizationName?: string; confirmedRevenueMinor: number; confirmedBookings: number }>; paymentSettlementAvailable: false; }
export interface AdminBookingDetails extends Omit<AdminBooking, "event" | "organizer"> {
  event: null | { id: string; code: string; title: string; startsAt?: string; endsAt?: string; venue: { name: string; address: string; city: string; country: string } };
  organizer: AdminBooking["organizer"];
  tickets: Array<{ name: string; quantity: number; unitPriceMinor: number; totalPriceMinor: number; currency: string }>;
  subtotalMinor: number; discountMinor: number; taxMinor: number; updatedAt?: string;
}
export const workflowApi = {
  async organizerProfile() { return (await api.get<{ data: OrganizerProfile }>("/organizer/profile")).data.data; },
  async updateOrganizerProfile(input: { name?: string; organizationName?: string; about?: string; website?: string }) { return (await api.patch<{ data: OrganizerProfile }>("/organizer/profile", input, { headers: csrfRequestHeaders() })).data.data; },
  async organizerDashboard() { return (await api.get<{ data: OrganizerDashboardMetrics }>("/organizer/dashboard")).data.data; },
  async organizerBookings(query: { q?: string; eventId?: string; status?: "CONFIRMED" | "CANCELLED"; page?: number; limit?: number } = {}) { return (await api.get<OrganizerBookingsResponse>("/organizer/bookings", { params: query })).data; },
  async organizerTicketSummary() { return (await api.get<{ data: OrganizerTicketSummary }>("/organizer/tickets/summary")).data.data; },
  async organizerCheckIns(query: { q?: string; page?: number; limit?: number } = {}) { return (await api.get<{ data: OrganizerCheckIn[]; pagination: { page: number; limit: number; total: number; pages: number } }>("/organizer/tickets/check-ins", { params: query })).data; },
  async verifyTicket(token: string) { return (await api.post<{ data: TicketVerification }>("/organizer/tickets/verify", { token })).data.data; },
  async organizers(query: { status?: string; q?: string } = {}) { return (await api.get<{ data: OrganizerRequest[]; counts: Record<string, number> }>("/admin/organizers", { params: query })).data; },
  async reviewOrganizer(id: string, decision: "approve" | "reject", reason?: string) { return (await api.patch(`/admin/organizers/${id}/${decision}`, reason ? { reason } : {})).data; },
  async organizerEvents() { return (await api.get<{ data: EventRecord[] }>("/organizer/events")).data.data; },
  async organizerEvent(id: string) { return (await api.get<{ data: EventRecord }>(`/organizer/events/${id}`)).data.data; },
  async createOrganizerEvent(input: EventInput) { return (await api.post<{ data: EventRecord }>("/organizer/events", { ...input, status: "DRAFT", featured: false })).data.data; },
  async updateOrganizerEvent(id: string, input: Partial<EventInput>) { const { status: _status, featured: _featured, ...editable } = input; return (await api.put<{ data: EventRecord }>(`/organizer/events/${id}`, editable)).data.data; },
  async deleteOrganizerEvent(id: string) { await api.delete(`/organizer/events/${id}`); },
  async submitEvent(id: string) { return (await api.post(`/organizer/events/${id}/submit`)).data; },
  async reviewEvents() { return (await api.get<{ data: EventRecord[] }>("/admin/events/review")).data.data; },
  async reviewEvent(id: string, decision: "approve" | "reject", reason?: string) { return (await api.patch(`/admin/events/${id}/${decision}`, reason ? { reason } : {})).data; },
  async publishEvent(id: string, publish: boolean) { return (await api.patch(`/admin/events/${id}/${publish ? "publish" : "unpublish"}`)).data; },
  async customers(query: { q?: string; status?: "ACTIVE" | "SUSPENDED"; page?: number; limit?: number } = {}) { return (await api.get<AdminCustomersResponse>("/admin/customers", { params: query })).data; },
  async customer(id: string, query: { page?: number; limit?: number } = {}) { return (await api.get<{ data: AdminCustomerDetails }>(`/admin/customers/${encodeURIComponent(id)}`, { params: query })).data.data; },
  async setCustomerSuspended(id: string, suspended: boolean) { return (await api.post<{ data: AdminCustomer }>(`/admin/customers/${encodeURIComponent(id)}/${suspended ? "suspend" : "reactivate"}`)).data.data; },
  async adminBookingSummary() { return (await api.get<{ data: AdminBookingSummary }>("/admin/bookings/summary")).data.data; },
  async adminDashboard(query: { from: string; to: string }) { return (await api.get<{ data: AdminDashboardSummary }>("/admin/dashboard/summary", { params: query })).data.data; },
  async adminBookings(query: { q?: string; status?: AdminBooking["status"]; eventId?: string; from?: string; to?: string; page?: number; limit?: number } = {}) { return (await api.get<AdminBookingsResponse>("/admin/bookings", { params: query })).data; },
  async adminBooking(id: string) { return (await api.get<{ data: AdminBookingDetails }>(`/admin/bookings/${encodeURIComponent(id)}`)).data.data; },
  async adminEventReport(query: { from: string; to: string; q?: string; page?: number; limit?: number }) { return (await api.get<AdminReportPage<AdminEventReportRow>>("/admin/reports/events", { params: query })).data; },
  async adminOrganizerReport(query: { from: string; to: string; q?: string; status?: AdminOrganizerReportRow["status"]; page?: number; limit?: number }) { return (await api.get<AdminReportPage<AdminOrganizerReportRow>>("/admin/reports/organizers", { params: query })).data; },
  async adminRevenueReport(query: { from: string; to: string }) { return (await api.get<{ data: AdminRevenueReport }>("/admin/reports/revenue", { params: query })).data.data; },
};
