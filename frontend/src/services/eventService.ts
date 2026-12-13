import { api } from "./authService";

export interface EventRecord {
  id: string; code: string; title: string; description: string; bannerUrl: string; startsAt: string; endsAt: string;
  status: string; approvalStatus?: string; publicationStatus?: string; rejectionReason?: string; organizerId?: string; featured: boolean; category: string; categoryId: string; venue: { id: string; name: string; address: string; city: string; country: string; timezone: string };
  city: string; address: string; ticketPrice: number; ticketPriceMinor: number; capacity: number; totalSeats: number;
  availableSeats: number; reservedSeats: number; soldSeats: number; isPast: boolean; isSoldOut: boolean;
}
export interface EventCategory { id: string; name: string; slug: string; eventCount: number; }
export interface EventQuery { q?: string; city?: string; categoryId?: string; category?: string; from?: string; to?: string; minPrice?: number; maxPrice?: number; sort?: string; page?: number; limit?: number; featured?: boolean; admin?: boolean; status?: string; organizer?: string; }
export interface EventPage { data: EventRecord[]; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface EventInput {
  code: string; title: string; description: string; bannerUrl?: string; categoryId: string;
  venue: { name: string; address: string; city: string; country: string; timezone: string };
  startsAt: string; endsAt: string; ticketPrice: number; totalSeats: number; status: string; featured: boolean;
}

function params(query: EventQuery) {
  return Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== ""));
}

export const eventService = {
  async list(query: EventQuery = {}): Promise<EventPage> {
    const route = query.q || query.city || query.categoryId || query.category || query.from || query.to || query.minPrice !== undefined || query.maxPrice !== undefined ? "/events/search" : "/events";
    const normalized = { ...query, ...(query.featured !== undefined ? { featured: String(query.featured) } : {}), ...(query.admin !== undefined ? { admin: String(query.admin) } : {}) } as EventQuery;
    return (await api.get<EventPage>(route, { params: params(normalized) })).data;
  },
  async get(id: string, admin = false): Promise<EventRecord> { return (await api.get<{ data: EventRecord }>("/events/" + id, { params: admin ? { admin: true } : undefined })).data.data; },
  async categories(): Promise<EventCategory[]> { return (await api.get<{ data: EventCategory[] }>("/events/categories")).data.data; },
  async create(input: EventInput): Promise<EventRecord> { return (await api.post<{ data: EventRecord }>("/events", input)).data.data; },
  async update(id: string, input: Partial<EventInput>): Promise<EventRecord> { return (await api.put<{ data: EventRecord }>("/events/" + id, input)).data.data; },
  async remove(id: string): Promise<void> { await api.delete("/events/" + id); },
  async addSeats(id: string, quantity: number): Promise<EventRecord> { return (await api.post<{ data: EventRecord }>("/events/" + id + "/add-seats", { quantity })).data.data; },
};

export function eventError(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { status?: number; data?: { error?: string } } }).response;
    if (response?.data?.error) return response.data.error;
    if (response?.status) return `The events API returned HTTP ${response.status}. Try again.`;
  }
  if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "ERR_NETWORK") return "Cannot reach the events API. Check the backend server and try again.";
  return error instanceof Error ? error.message : "Events could not be loaded. Try again.";
}
