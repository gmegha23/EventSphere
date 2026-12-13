import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { eventError, eventService, type EventCategory, type EventRecord } from "../../services/eventService";
import { workflowApi } from "../../services/workflowService";

export default function AdminEventsPage() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [filters, setFilters] = useState({ q: "", categoryId: "", status: "", organizer: "", from: "", to: "" });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [seatEvent, setSeatEvent] = useState<EventRecord | null>(null);
  const [seatQuantity, setSeatQuantity] = useState(1);

  useEffect(() => { void eventService.categories().then(setCategories).catch((reason) => setError(eventError(reason))); }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    eventService.list({
      admin: true, q: applied.q || undefined, categoryId: applied.categoryId || undefined,
      status: applied.status || undefined, organizer: applied.organizer || undefined, from: applied.from ? new Date(applied.from).toISOString() : undefined,
      to: applied.to ? new Date(applied.to + "T23:59:59").toISOString() : undefined,
      page, limit: 10, sort: "newest",
    }).then((result) => { if (active) { setEvents(result.data); setPages(Math.max(1, result.pagination.pages)); } })
      .catch((reason) => { if (active) setError(eventError(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applied, page, refreshKey]);

  const searchEvents = (form: FormEvent) => {
    form.preventDefault();
    setPage(1);
    setApplied({ ...filters, q: search });
  };
  const remove = async (event: EventRecord) => {
    if (!window.confirm("Delete “" + event.title + "”? Events with active bookings cannot be deleted.")) return;
    try { await eventService.remove(event.id); setNotice("Event deleted."); setRefreshKey((key) => key + 1); }
    catch (reason) { setError(eventError(reason)); }
  };
  const addSeats = async () => {
    if (!seatEvent) return;
    try { await eventService.addSeats(seatEvent.id, seatQuantity); setSeatEvent(null); setNotice(seatQuantity + " seats added."); setRefreshKey((key) => key + 1); }
    catch (reason) { setError(eventError(reason)); }
  };
  const publish = async (event: EventRecord) => {
    try {
      const isPublished = event.publicationStatus === "PUBLISHED" || (event.publicationStatus === undefined && event.status === "APPROVED");
      await workflowApi.publishEvent(event.id, !isPublished);
      setNotice(isPublished ? "Event unpublished." : "Event published.");
      setRefreshKey((key) => key + 1);
    } catch (reason) { setError(eventError(reason)); }
  };

  return <AdminShell title="Manage events">
    {notice && <div role="status" className="mb-4 flex justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification">Dismiss</button></div>}
    {error && <div role="alert" className="mb-4 flex justify-between rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900">{error}<button onClick={() => setError("")} aria-label="Dismiss error">Dismiss</button></div>}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 p-5">
        <div><h2 className="text-lg font-bold text-[#101735]">Event catalogue</h2><p className="text-sm text-slate-500">Create, publish and maintain event inventory.</p></div>
        <form onSubmit={searchEvents} className="grid w-full gap-2 sm:grid-cols-2 xl:w-auto xl:grid-cols-3">
          <input aria-label="Search events" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, venue..." className="rounded-lg border border-slate-300 px-3 py-2" />
          <select aria-label="Filter by category" value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <select aria-label="Filter by status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"><option value="">All statuses</option>{["DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED", "REJECTED", "SUSPENDED", "CANCELLED"].map((status) => <option key={status}>{status}</option>)}</select>
          <input aria-label="Filter by organizer" value={filters.organizer} onChange={(e) => setFilters({ ...filters, organizer: e.target.value })} placeholder="Organizer name or email" className="rounded-lg border border-slate-300 px-3 py-2" />
          <input aria-label="Filter start date" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input aria-label="Filter end date" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <button className="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white">Apply filters</button>
        </form>
      </div>
      {loading ? <div className="space-y-3 p-6">{[1, 2, 3].map((item) => <div key={item} className="h-14 animate-pulse rounded bg-slate-100" />)}</div> : events.length ? <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Event</th><th className="px-4 py-3">Schedule</th><th className="px-4 py-3">Tickets</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{events.map((event) => <tr key={event.id} className="hover:bg-slate-50">
            <td className="px-5 py-4"><Link to={"/admin/events/" + event.id} className="font-bold text-[#101735] hover:text-violet-700">{event.title}</Link><p className="mt-1 text-xs text-slate-500">{event.category} · {event.venue.name}, {event.city}</p>{event.organizerId && <p className="mt-1 text-xs text-slate-400">Organizer ID: {event.organizerId}</p>}</td>
            <td className="px-4 py-4 text-slate-600">{new Date(event.startsAt).toLocaleString()}</td>
            <td className="px-4 py-4"><span className="font-semibold">{event.availableSeats}</span><span className="text-slate-500"> / {event.capacity}</span></td>
            <td className="px-4 py-4"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{event.status}</span></td>
            <td className="px-5 py-4"><div className="flex justify-end gap-2">
              <button disabled={event.approvalStatus !== "APPROVED" && event.status !== "APPROVED"} onClick={() => void publish(event)} className="rounded-lg border px-2.5 py-1.5 font-semibold hover:bg-slate-100 disabled:opacity-40">{event.publicationStatus === "PUBLISHED" || (event.publicationStatus === undefined && event.status === "APPROVED") ? "Unpublish" : "Publish"}</button>
              <button onClick={() => { setSeatEvent(event); setSeatQuantity(1); }} className="rounded-lg border px-2.5 py-1.5 font-semibold hover:bg-slate-100">+ Seats</button>
              <Link to={"/admin/events/" + event.id + "/edit"} className="rounded-lg border px-2.5 py-1.5 font-semibold hover:bg-slate-100">Edit</Link>
              <button onClick={() => void remove(event)} className="rounded-lg border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50">Delete</button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : !error ? <div className="p-12 text-center"><h3 className="font-bold">No events found</h3><p className="mt-2 text-sm text-slate-500">Create an event or change your search.</p><Link to="/admin/events/new" className="mt-4 inline-block rounded-lg bg-violet-700 px-4 py-2 font-bold text-white">Create event</Link></div> : null}
      {!loading && pages > 1 && <div className="flex items-center justify-center gap-4 border-t p-4"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-4 py-2 disabled:opacity-40">Previous</button><span>Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border px-4 py-2 disabled:opacity-40">Next</button></div>}
    </section>
    {seatEvent && <div role="presentation" className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="seat-modal-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 id="seat-modal-title" className="text-xl font-bold">Add event seats</h2><p className="mt-1 text-sm text-slate-600">{seatEvent.title}</p><label htmlFor="seat-quantity" className="mt-5 block text-sm font-semibold">Additional seats</label><input id="seat-quantity" type="number" min="1" max="1000000" value={seatQuantity} onChange={(e) => setSeatQuantity(Number(e.target.value))} className="mt-1 w-full rounded-lg border px-3 py-2" /><div className="mt-6 flex justify-end gap-3"><button onClick={() => setSeatEvent(null)} className="rounded-lg border px-4 py-2 font-semibold">Cancel</button><button onClick={() => void addSeats()} disabled={!Number.isInteger(seatQuantity) || seatQuantity < 1} className="rounded-lg bg-violet-700 px-4 py-2 font-bold text-white disabled:opacity-50">Add seats</button></div></section></div>}
  </AdminShell>;
}
