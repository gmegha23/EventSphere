import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type OrganizerDashboardMetrics } from "../../services/workflowService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

function EmptyPanel({ children }: { children: string }) { return <p className="rounded-xl border border-dashed border-slate-200 px-4 py-7 text-center text-sm text-slate-500">{children}</p>; }

export default function OrganizerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<OrganizerDashboardMetrics | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await workflowApi.organizerDashboard()); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (user?.organizerStatus === "APPROVED") void load(); else setLoading(false); }, [load, retry, user?.organizerStatus]);

  if (user?.organizerStatus !== "APPROVED") {
    const rejected = user?.organizerStatus === "REJECTED";
    return <div className="mx-auto max-w-3xl"><div className={`overflow-hidden rounded-3xl border bg-white shadow-sm ${rejected ? "border-rose-200" : "border-amber-200"}`}><div className={`h-2 ${rejected ? "bg-rose-500" : "bg-amber-400"}`} /><div className="p-6 sm:p-8"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${rejected ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-800"}`}>{rejected ? "Application rejected" : "Pending review"}</span><h1 className="mt-4 text-2xl font-black text-[#101735]">{rejected ? "Your organizer application needs attention" : "Your organizer workspace is being prepared"}</h1><p className="mt-3 leading-7 text-slate-600">{rejected ? user?.rejectionReason || "Please contact EventSphere support for next steps." : "An administrator is reviewing your organization details. Your event workspace will open after approval."}</p><Link to="/organizer/profile" className="mt-6 inline-flex rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Review organization profile</Link></div></div></div>;
  }

  const cards = data ? [
    { label: "Total Events", value: data.totalEvents.toLocaleString(), icon: "◈", tone: "violet" },
    { label: "Published Events", value: data.publishedEvents.toLocaleString(), icon: "↗", tone: "indigo" },
    { label: "Total Bookings", value: data.totalBookings.toLocaleString(), icon: "▤", tone: "sky" },
    { label: "Confirmed Bookings", value: data.confirmedBookings.toLocaleString(), icon: "✓", tone: "emerald" },
    { label: "Cancelled Bookings", value: data.cancelledBookings.toLocaleString(), icon: "↺", tone: "slate" },
    { label: "Confirmed Ticket Sales Revenue", value: money.format(data.confirmedRevenueMinor / 100), icon: "₹", tone: "amber" },
  ] : [];
  const trend = data?.bookingTrend.map((item) => ({ ...item, month: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(new Date(item.month)), revenue: item.confirmedRevenueMinor / 100 })) ?? [];

  return <div className="mx-auto max-w-[1380px]">
    <OrganizerPageHeader eyebrow="Organizer workspace" title={`Welcome back, ${user?.name?.split(" ")[0] ?? "Organizer"}.`} description="A clear view of your events, bookings, and confirmed ticket sales." actions={<Link to="/organizer/events/new" className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-200"><span aria-hidden="true">＋</span>Create Event</Link>} />

    {loading && <div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>}
    {!loading && error && <div className="rounded-2xl border border-rose-200 bg-white p-6"><h2 className="font-bold text-[#101735]">Dashboard metrics could not be loaded</h2><p role="alert" className="mt-2 text-sm text-rose-700">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && data && <>
      <section aria-label="Organizer statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map((card) => <article key={card.label} className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_5px_18px_rgba(16,23,53,.04)] transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-slate-500">{card.label}</p><p className="mt-3 text-3xl font-black tracking-tight text-[#101735]">{card.value}</p></div><span className={`grid h-11 w-11 place-items-center rounded-xl text-lg font-black ${card.tone === "violet" ? "bg-violet-50 text-violet-700" : card.tone === "indigo" ? "bg-indigo-50 text-indigo-700" : card.tone === "sky" ? "bg-sky-50 text-sky-700" : card.tone === "emerald" ? "bg-emerald-50 text-emerald-700" : card.tone === "amber" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{card.icon}</span></div></article>)}</section>

      <section className="mt-7 grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,.8fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Last six months</p><h2 className="mt-1 text-lg font-black text-[#101735]">Booking trends</h2></div><Link to="/organizer/performance" className="text-sm font-bold text-violet-700 hover:text-violet-900">View performance →</Link></div>
          {trend.length ? <div className="mt-5 h-64" role="img" aria-label="Monthly confirmed and cancelled booking trends"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}><CartesianGrid stroke="#eef0f6" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><Tooltip cursor={{ fill: "#f5f3ff" }} /><Bar dataKey="confirmedBookings" name="Confirmed" fill="#6d55d9" radius={[5, 5, 0, 0]} /><Bar dataKey="cancelledBookings" name="Cancelled" fill="#cbd5e1" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyPanel>No booking trend data is available yet.</EmptyPanel>}
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Confirmed only</p><h2 className="mt-1 text-lg font-black text-[#101735]">Revenue</h2></div>
          {trend.some((item) => item.revenue > 0) ? <div className="mt-5 h-64" role="img" aria-label="Monthly revenue from confirmed bookings"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}><CartesianGrid stroke="#eef0f6" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><YAxis tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} /><Tooltip formatter={(value) => money.format(Number(value))} /><Bar dataKey="revenue" name="Revenue" radius={[6, 6, 0, 0]}>{trend.map((item) => <Cell key={item.month} fill="#8b75e8" />)}</Bar></BarChart></ResponsiveContainer></div> : <EmptyPanel>Revenue trends will appear after confirmed bookings.</EmptyPanel>}
        </article>
      </section>

      <section className="mt-7 grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Latest activity</p><h2 className="mt-1 text-lg font-black text-[#101735]">Recent bookings</h2></div><Link to="/organizer/bookings" className="text-sm font-bold text-violet-700">All bookings →</Link></div>
          <div className="mt-4 divide-y divide-slate-100">{data.recentBookings.map((booking) => <Link key={booking.id} to={`/organizer/events/${booking.event.id}/bookings`} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 hover:bg-slate-50"><div className="min-w-0"><p className="truncate text-sm font-bold text-[#101735]">{booking.customer.name} <span className="font-normal text-slate-500">· {booking.event.title}</span></p><p className="mt-1 text-xs text-slate-500">{booking.reference} · {dateTime.format(new Date(booking.bookedAt))}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${booking.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{booking.status}</span><span className="text-sm font-black text-[#101735]">{money.format(booking.totalMinor / 100)}</span></div></Link>)}{!data.recentBookings.length && <EmptyPanel>No bookings to show yet.</EmptyPanel>}</div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Coming up</p><h2 className="mt-1 text-lg font-black text-[#101735]">Upcoming events</h2></div><Link to="/organizer/events" className="text-sm font-bold text-violet-700">My Events →</Link></div>
          <div className="mt-4 space-y-3">{data.upcomingEvents.map((event) => <Link key={event.id} to={`/organizer/events/${event.id}`} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-violet-200 hover:bg-violet-50/40"><div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-[#211747] to-violet-600">{event.bannerUrl && <img src={event.bannerUrl} alt="" className="h-full w-full object-cover" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#101735]">{event.title}</p><p className="mt-1 truncate text-xs text-slate-500">{dateTime.format(new Date(event.startsAt))} · {event.venue.name}</p></div><span className="text-xs font-semibold text-slate-500">{event.availableSeats}/{event.capacity}</span></Link>)}{!data.upcomingEvents.length && <EmptyPanel>You have no upcoming events scheduled.</EmptyPanel>}</div>
        </article>
      </section>

      <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">At a glance</p><h2 className="mt-1 text-lg font-black text-[#101735]">Event performance</h2></div><Link to="/organizer/performance" className="text-sm font-bold text-violet-700">Open performance →</Link></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.eventPerformance.slice(0, 3).map((event) => <article key={event.eventId} className="rounded-xl border border-slate-100 bg-slate-50/60 p-4"><div className="flex items-start justify-between gap-2"><p className="line-clamp-2 text-sm font-bold text-[#101735]">{event.title}</p><span className="shrink-0 rounded-full bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-800">{event.publicationStatus}</span></div><div className="mt-4 grid grid-cols-2 gap-3 text-xs"><p className="text-slate-500">Tickets sold <strong className="block pt-1 text-base text-slate-900">{event.ticketsSold}</strong></p><p className="text-slate-500">Revenue <strong className="block pt-1 text-base text-slate-900">{money.format(event.confirmedRevenueMinor / 100)}</strong></p></div></article>)}{!data.eventPerformance.length && <div className="sm:col-span-2 xl:col-span-3"><EmptyPanel>Create an event to see its performance here.</EmptyPanel></div>}</div>
      </section>
    </>}
  </div>;
}
