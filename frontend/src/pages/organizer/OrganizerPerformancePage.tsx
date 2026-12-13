import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type OrganizerDashboardMetrics } from "../../services/workflowService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default function OrganizerPerformancePage() {
  const [data, setData] = useState<OrganizerDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await workflowApi.organizerDashboard()); } catch (reason) { setError(getErrorMessage(reason)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, retry]);
  const events = useMemo(() => (data?.eventPerformance ?? []).filter((event) => event.title.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b.confirmedRevenueMinor - a.confirmedRevenueMinor), [data, query]);

  return <div className="mx-auto max-w-[1380px]"><OrganizerPageHeader eyebrow="Insights" title="Event performance" description="Review ticket sales, available inventory, booking outcomes, and confirmed revenue across your events." actions={<Link to="/organizer/bookings" className="rounded-xl border border-violet-200 px-4 py-3 text-sm font-bold text-violet-800 hover:bg-violet-50">Open bookings</Link>} />
    {loading && <div role="status" className="grid gap-4 py-5 md:grid-cols-2">{[1, 2, 3, 4].map((item) => <div key={item} className="h-44 animate-pulse rounded-2xl border bg-white" />)}</div>}
    {!loading && error && <div className="rounded-2xl border border-rose-200 bg-white p-6"><p role="alert" className="text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Tickets sold", data?.eventPerformance.reduce((sum, event) => sum + event.ticketsSold, 0) ?? 0],
          ["Confirmed bookings", data?.confirmedBookings ?? 0],
          ["Cancelled bookings", data?.cancelledBookings ?? 0],
          ["Confirmed revenue", money.format((data?.confirmedRevenueMinor ?? 0) / 100)],
        ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-semibold text-slate-500">{label}</p><p className="mt-3 text-2xl font-black text-[#101735]">{value}</p></article>)}
      </section>
      <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-black text-[#101735]">Performance by event</h2><p className="mt-1 text-sm text-slate-500">Revenue includes confirmed bookings only.</p></div><label className="sr-only" htmlFor="performance-search">Search events</label><input id="performance-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search events" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm sm:w-64" /></div>
        {events.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{["Event", "Tickets sold", "Available seats", "Confirmed", "Cancelled", "Revenue"].map((label) => <th key={label} className="px-5 py-3 font-bold">{label}</th>)}</tr></thead><tbody>{events.map((event) => <tr key={event.eventId} className="border-t border-slate-100"><td className="px-5 py-4"><Link to={`/organizer/events/${event.eventId}`} className="font-bold text-[#101735] hover:text-violet-800">{event.title}</Link><p className="mt-1 text-xs text-slate-500">{new Date(event.startsAt).toLocaleDateString("en-IN")} · {event.publicationStatus}</p></td><td className="px-5 py-4 font-semibold">{event.ticketsSold}</td><td className="px-5 py-4">{event.availableSeats} / {event.totalSeats}</td><td className="px-5 py-4 text-emerald-800">{event.confirmedBookings}</td><td className="px-5 py-4 text-slate-600">{event.cancelledBookings}</td><td className="px-5 py-4 font-bold">{money.format(event.confirmedRevenueMinor / 100)}</td></tr>)}</tbody></table></div> : <div className="p-10 text-center"><h3 className="font-bold text-[#101735]">{data?.eventPerformance.length ? "No events match your search" : "No event performance yet"}</h3><p className="mt-2 text-sm text-slate-500">{data?.eventPerformance.length ? "Try another event name." : "Create an event and customer booking activity will appear here."}</p></div>}
      </section>
    </>}
  </div>;
}
