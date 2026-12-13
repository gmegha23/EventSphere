import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { eventService, type EventRecord } from "../../services/eventService";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type AdminBooking, type AdminBookingSummary } from "../../services/workflowService";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const pageSize = 10;
type BookingStatus = AdminBooking["status"];
function money(amount: number, currency: string) { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount / 100); }
function statusStyle(status: BookingStatus) {
  if (status === "CONFIRMED") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  if (status === "CANCELLED") return "bg-slate-100 text-slate-700 ring-slate-200";
  if (status === "PENDING") return "bg-amber-50 text-amber-800 ring-amber-200";
  return "bg-rose-50 text-rose-800 ring-rose-200";
}

export default function AdminBookingsPage() {
  const [summary, setSummary] = useState<AdminBookingSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventError, setEventError] = useState("");
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [eventId, setEventId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filters, setFilters] = useState({ q: "", status: "" as "" | BookingStatus, eventId: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    workflowApi.adminBookingSummary().then((value) => { if (active) { setSummary(value); setSummaryError(""); } })
      .catch((reason) => { if (active) setSummaryError(getErrorMessage(reason)); });
    eventService.list({ admin: true, limit: 100 }).then((value) => { if (active) setEvents(value.data); })
      .catch((reason) => { if (active) setEventError(getErrorMessage(reason)); });
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await workflowApi.adminBookings({
        q: filters.q || undefined, status: filters.status || undefined, eventId: filters.eventId || undefined,
        from: filters.from || undefined, to: filters.to || undefined, page, limit: pageSize,
      });
      setBookings(result.data); setTotal(result.pagination.total); setPages(result.pagination.pages);
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [filters, page]);
  useEffect(() => { void load(); }, [load, retry]);

  const applyFilters = (event: FormEvent) => {
    event.preventDefault(); setPage(1); setFilters({ q: search.trim(), status, eventId, from, to });
  };
  const clearFilters = () => {
    setSearch(""); setStatus(""); setEventId(""); setFrom(""); setTo(""); setPage(1);
    setFilters({ q: "", status: "", eventId: "", from: "", to: "" });
  };
  const metrics = [
    { label: "Total bookings", value: summary?.totalBookings, note: "All booking statuses", color: "text-violet-700" },
    { label: "Confirmed bookings", value: summary?.confirmedBookings, note: "Successfully reserved", color: "text-emerald-700" },
    { label: "Cancelled bookings", value: summary?.cancelledBookings, note: "Kept in booking history", color: "text-slate-600" },
    { label: "Confirmed ticket sales", value: summary ? money(summary.confirmedRevenueMinor, "INR") : undefined, note: "Confirmed bookings only", color: "text-indigo-700" },
  ];

  return <AdminShell title="All Bookings">
    <section aria-label="Booking overview" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className={`text-xs font-bold uppercase tracking-wide ${metric.color}`}>{metric.label}</p><p className="mt-2 text-2xl font-black text-[#101735]">{metric.value === undefined ? "—" : typeof metric.value === "number" ? metric.value.toLocaleString() : metric.value}</p><p className="mt-1 text-xs text-slate-500">{metric.note}</p></article>)}
    </section>
    {summaryError && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Booking overview could not be loaded: {summaryError}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-black text-[#101735]">Booking records</h2><p className="mt-1 text-sm text-slate-500">Search and review reservations across every customer and event.</p></div><Link to="/admin/dashboard" className="text-sm font-bold text-violet-700 hover:text-violet-900">Admin overview →</Link></div>
      <form onSubmit={applyFilters} className="grid gap-3 border-b border-slate-100 pb-5 md:grid-cols-2 xl:grid-cols-[minmax(15rem,1.5fr)_12rem_minmax(12rem,1fr)_10rem_10rem_auto] xl:items-end">
        <label className="block text-xs font-bold text-slate-600">Search bookings<input aria-label="Search bookings" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Reference, customer, email, or event" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100" /></label>
        <label className="block text-xs font-bold text-slate-600">Booking status<select aria-label="Filter by booking status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All statuses</option><option value="PENDING">Pending</option><option value="CONFIRMED">Confirmed</option><option value="CANCELLED">Cancelled</option><option value="EXPIRED">Expired</option></select></label>
        <label className="block text-xs font-bold text-slate-600">Event<select aria-label="Filter by event" value={eventId} onChange={(event) => setEventId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All events</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select>{eventError && <span className="mt-1 block text-xs font-normal text-rose-700">Event filter unavailable.</span>}</label>
        <label className="block text-xs font-bold text-slate-600">From<input aria-label="From date" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label>
        <label className="block text-xs font-bold text-slate-600">To<input aria-label="To date" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label>
        <div className="flex gap-2"><button type="submit" className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Apply</button><button type="button" onClick={clearFilters} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Clear</button></div>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500"><p>Showing {bookings.length} of {total.toLocaleString()} booking{total === 1 ? "" : "s"}</p><p>Page {page} of {Math.max(pages, 1)}</p></div>
      {loading && <div role="status" aria-label="Loading bookings" className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-600">Loading bookings…</div>}
      {!loading && error && <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center"><h3 className="font-black text-[#101735]">Bookings could not be loaded</h3><p role="alert" className="mt-2 text-sm text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
      {!loading && !error && bookings.length === 0 && <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center"><span aria-hidden="true" className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-lg text-violet-700">▤</span><h3 className="mt-3 font-black text-[#101735]">{filters.q || filters.status || filters.eventId || filters.from || filters.to ? "No bookings match these filters" : "No bookings yet"}</h3><p className="mt-1 text-sm text-slate-600">{filters.q || filters.status || filters.eventId || filters.from || filters.to ? "Clear or adjust the filters to see more records." : "Customer reservations will appear here."}</p></div>}
      {!loading && !error && bookings.length > 0 && <>
        <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 xl:block"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{["Booking", "Customer", "Event", "Organizer", "Tickets", "Amount", "Booked", "Status", ""].map((heading) => <th key={heading} className="px-3 py-3 font-bold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{bookings.map((booking) => <tr key={booking.id} className="hover:bg-slate-50/70"><td className="px-3 py-4"><Link to={`/admin/bookings/${booking.id}`} className="font-mono text-xs font-black text-violet-700 hover:text-violet-900">{booking.reference}</Link><span className="mt-1 block font-mono text-[10px] text-slate-400">{booking.id}</span></td><td className="px-3 py-4"><p className="font-bold text-[#101735]">{booking.customer.name}</p><p className="text-xs text-slate-500">{booking.customer.email}</p></td><td className="px-3 py-4"><p className="font-semibold text-[#101735]">{booking.event.title}</p><p className="text-xs text-slate-500">{[booking.event.venue, booking.event.city].filter(Boolean).join(", ")}</p></td><td className="px-3 py-4"><p className="font-semibold">{booking.organizer.name}</p><p className="text-xs text-slate-500">{booking.organizer.organizationName}</p></td><td className="px-3 py-4">{booking.ticketQuantity}</td><td className="px-3 py-4 font-bold">{money(booking.totalMinor, booking.currency)}</td><td className="px-3 py-4 text-xs text-slate-600">{booking.bookedAt ? dateTime.format(new Date(booking.bookedAt)) : "—"}</td><td className="px-3 py-4"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusStyle(booking.status)}`}>{booking.status}</span></td><td className="px-3 py-4 text-right"><Link aria-label={`View booking ${booking.reference}`} to={`/admin/bookings/${booking.id}`} className="font-bold text-violet-700">View</Link></td></tr>)}</tbody></table></div>
        <div className="mt-4 grid gap-3 xl:hidden">{bookings.map((booking) => <article key={booking.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Booking reference</p><Link to={`/admin/bookings/${booking.id}`} className="mt-1 block break-all font-mono text-sm font-black text-violet-700">{booking.reference}</Link></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusStyle(booking.status)}`}>{booking.status}</span></div><dl className="mt-4 grid gap-3 sm:grid-cols-2"><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Customer</dt><dd className="mt-1 font-bold text-[#101735]">{booking.customer.name}</dd><dd className="break-all text-xs text-slate-500">{booking.customer.email}</dd></div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Event</dt><dd className="mt-1 font-bold text-[#101735]">{booking.event.title}</dd><dd className="text-xs text-slate-500">{booking.organizer.name}</dd></div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Tickets · Total</dt><dd className="mt-1 font-semibold text-[#101735]">{booking.ticketQuantity} · {money(booking.totalMinor, booking.currency)}</dd></div><div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Booked</dt><dd className="mt-1 text-sm text-slate-700">{booking.bookedAt ? dateTime.format(new Date(booking.bookedAt)) : "—"}</dd></div></dl><Link to={`/admin/bookings/${booking.id}`} className="mt-4 inline-flex text-sm font-bold text-violet-700">View booking details →</Link></article>)}</div>
        <div className="mt-5 flex items-center justify-end gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40">Previous</button><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40">Next</button></div>
      </>}
    </section>
  </AdminShell>;
}
