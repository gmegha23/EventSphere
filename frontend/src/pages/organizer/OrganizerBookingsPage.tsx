import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type OrganizerBooking, type OrganizerDashboardMetrics } from "../../services/workflowService";
import type { EventRecord } from "../../services/eventService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const pageSize = 10;
function statusClass(status: OrganizerBooking["status"]) { return status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-100 text-slate-700 ring-slate-200"; }

export default function OrganizerBookingsPage() {
  const { eventId } = useParams();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventsError, setEventsError] = useState("");
  const [summary, setSummary] = useState<OrganizerDashboardMetrics | null>(null);
  const [bookings, setBookings] = useState<OrganizerBooking[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [selectedEventId, setSelectedEventId] = useState(eventId ?? "");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => { setSelectedEventId(eventId ?? ""); setPage(1); }, [eventId]);
  useEffect(() => {
    workflowApi.organizerEvents().then(setEvents).catch((reason) => setEventsError(getErrorMessage(reason)));
    workflowApi.organizerDashboard().then(setSummary).catch(() => setSummary(null));
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await workflowApi.organizerBookings({ q: appliedQuery || undefined, eventId: eventId || selectedEventId || undefined, status: status ? status as "CONFIRMED" | "CANCELLED" : undefined, page, limit: pageSize });
      setBookings(result.data); setTotal(result.pagination.total); setPages(result.pagination.pages);
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [appliedQuery, eventId, page, selectedEventId, status]);
  useEffect(() => { void load(); }, [load, retry]);

  const search = (event: FormEvent) => { event.preventDefault(); setPage(1); setAppliedQuery(query.trim()); };
  const changeStatus = (value: string) => { setStatus(value); setPage(1); };
  const changeEvent = (value: string) => { setSelectedEventId(value); setPage(1); };
  const currentEvent = events.find((event) => event.id === (eventId || selectedEventId));
  const hasActiveFilters = Boolean(appliedQuery || status || eventId || selectedEventId);

  return <div className="mx-auto max-w-[1380px]">
    <OrganizerPageHeader eyebrow="Sales & reservations" title={eventId ? currentEvent?.title ?? "Event bookings" : "Organizer Bookings"} description="Review customer reservations across events managed by your organizer account." actions={<Link to={eventId ? "/organizer/events" : "/organizer/dashboard"} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-white">{eventId ? "← My Events" : "← Overview"}</Link>} />

    {summary && <section aria-label="Booking summary" className="mb-6 grid gap-3 sm:grid-cols-3">{[["Total bookings", summary.totalBookings, "text-violet-700"], ["Confirmed", summary.confirmedBookings, "text-emerald-700"], ["Cancelled", summary.cancelledBookings, "text-slate-500"]].map(([label, value, color]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className={`text-xs font-bold uppercase tracking-wide ${color}`}>{label}</p><p className="mt-2 text-2xl font-black text-[#101735]">{Number(value).toLocaleString()}</p></article>)}</section>}

    <form onSubmit={search} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(15rem,1fr)_13rem_12rem_auto] md:items-end">
      <label className="block text-xs font-bold text-slate-600">Search bookings<input aria-label="Search bookings" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Customer name or booking ID" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100" /></label>
      <label className="block text-xs font-bold text-slate-600">Event<select aria-label="Filter by event" value={eventId || selectedEventId} disabled={Boolean(eventId)} onChange={(e) => changeEvent(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal disabled:bg-slate-100"><option value="">All my events</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>{eventsError && <span className="mt-1 block text-xs font-normal text-rose-700">Event filter unavailable.</span>}</label>
      <label className="block text-xs font-bold text-slate-600">Booking status<select aria-label="Filter by booking status" value={status} onChange={(e) => changeStatus(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All statuses</option><option value="CONFIRMED">Confirmed</option><option value="CANCELLED">Cancelled</option></select></label>
      <div className="flex gap-2"><button type="submit" className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Search</button><button type="button" onClick={() => { setQuery(""); setAppliedQuery(""); changeStatus(""); if (!eventId) changeEvent(""); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Clear</button></div>
    </form>

    {loading && <div role="status" className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">Loading bookings…</div>}
    {!loading && error && <div className="mt-6 rounded-2xl border border-rose-200 bg-white p-8 text-center"><h2 className="text-lg font-black text-[#101735]">Bookings could not be loaded</h2><p role="alert" className="mt-2 text-sm text-rose-700">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && bookings.length === 0 && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><span aria-hidden="true" className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-lg text-violet-700">▤</span><h2 className="mt-3 text-lg font-black text-[#101735]">{eventId ? "No bookings for this event yet" : hasActiveFilters ? "No bookings match these filters" : "No bookings yet"}</h2><p className="mt-1 text-sm text-slate-600">{hasActiveFilters && !eventId ? "Try changing the search or filters." : "Customer reservations for your events will appear here."}</p></div>}
    {!loading && !error && bookings.length > 0 && <>
      <p className="mt-5 text-sm font-medium text-slate-500">Showing {bookings.length} of {total} booking{total === 1 ? "" : "s"}</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">{bookings.map((booking) => <article key={booking.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Booking reference</p><h2 className="mt-1 break-all font-mono text-sm font-black text-[#101735]">{booking.reference}</h2></div><span className={`rounded-full px-3 py-1 text-[10px] font-bold ring-1 ${statusClass(booking.status)}`}>{booking.status}</span></div>
        <dl className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2"><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Customer</dt><dd className="mt-1 font-bold text-[#101735]">{booking.customer.name}</dd>{booking.customer.email && <dd className="break-all text-xs text-slate-500">{booking.customer.email}</dd>}</div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Event</dt><dd className="mt-1 font-bold text-[#101735]">{booking.event.title}</dd></div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Tickets</dt><dd className="mt-1 font-bold text-[#101735]">{booking.ticketQuantity}</dd></div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Total amount</dt><dd className="mt-1 font-bold text-[#101735]">{money.format(booking.totalMinor / 100)}</dd></div><div className="sm:col-span-2"><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Booking date</dt><dd className="mt-1 text-sm text-slate-700">{dateTime.format(new Date(booking.bookedAt))}</dd></div></dl>
      </article>)}</div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">Page {page} of {Math.max(pages, 1)}</p><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40">Previous</button><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40">Next</button></div></div>
    </>}
  </div>;
}
