import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EventCard, EventSkeleton } from "../../components/events/EventCard";
import { useAuth } from "../../hooks/useAuth";
import { eventError, eventService, type EventCategory, type EventRecord } from "../../services/eventService";
import { bookingService, type CustomerBooking } from "../../services/bookingService";
import { getErrorMessage } from "../../services/authService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [categoriesError, setCategoriesError] = useState("");
  const [bookingsError, setBookingsError] = useState("");

  const loadEvents = useCallback(async () => {
    setEventsLoading(true); setEventsError("");
    try { const result = await eventService.list({ limit: 4, sort: "upcoming" }); setEvents(result.data.slice(0, 4)); }
    catch (reason) { setEvents([]); setEventsError(eventError(reason)); }
    finally { setEventsLoading(false); }
  }, []);
  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true); setCategoriesError("");
    try { setCategories(await eventService.categories()); }
    catch (reason) { setCategories([]); setCategoriesError(eventError(reason)); }
    finally { setCategoriesLoading(false); }
  }, []);
  const loadBookings = useCallback(async () => {
    setBookingsLoading(true); setBookingsError("");
    try { setBookings(await bookingService.listMine()); }
    catch (reason) { setBookings([]); setBookingsError(getErrorMessage(reason)); }
    finally { setBookingsLoading(false); }
  }, []);
  useEffect(() => { void loadEvents(); void loadCategories(); void loadBookings(); }, [loadEvents, loadCategories, loadBookings]);

  const now = Date.now();
  const counts = useMemo(() => ({
    total: bookings.length,
    upcoming: bookings.filter((booking) => booking.status === "CONFIRMED" && booking.event && new Date(booking.event.endsAt).getTime() > now).length,
    confirmed: bookings.filter((booking) => booking.status === "CONFIRMED").length,
    cancelled: bookings.filter((booking) => ["CANCELLED", "EXPIRED"].includes(booking.status)).length,
  }), [bookings, now]);
  const recentBookings = useMemo(() => [...bookings].sort((a, b) => new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime()).slice(0, 3), [bookings]);

  return <main className="min-h-screen bg-[#f5f6fb] text-slate-900">
    <div className="mx-auto max-w-[1380px] space-y-7 px-4 py-6 sm:px-6 sm:py-8 lg:px-9 lg:py-9">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#211747] via-[#45328b] to-[#4f46e5] px-6 py-8 text-white shadow-lg sm:px-9 sm:py-10">
        <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-200">Your EventSphere workspace</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Welcome back, {user?.name || "there"}!</h1><p className="mt-3 max-w-xl leading-7 text-indigo-100">Find your next great experience and keep your event plans together in one place.</p></div><Link to="/events" className="inline-flex items-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-950 shadow-sm transition hover:bg-violet-50">Explore Events <span aria-hidden="true" className="ml-2">→</span></Link></div>
      </section>

      <section aria-label="Booking summary">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-700">Your account</p><h2 className="mt-1 text-xl font-black text-[#101735]">Booking activity</h2></div><Link to="/customer/bookings" className="text-sm font-bold text-violet-700 hover:text-violet-900">View My Bookings →</Link></div>
        {bookingsLoading ? <div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl border bg-white" />)}</div> : bookingsError ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-white p-5"><p role="alert" className="text-sm text-rose-800">Booking summary unavailable: {bookingsError}</p><button type="button" onClick={() => void loadBookings()} className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-bold text-rose-800">Retry</button></div> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[["Total Bookings", counts.total, "violet"], ["Upcoming Bookings", counts.upcoming, "indigo"], ["Confirmed", counts.confirmed, "emerald"], ["Cancelled", counts.cancelled, "slate"]].map(([label, value, tone]) => <article key={String(label)} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_5px_18px_rgba(16,23,53,.04)] transition hover:-translate-y-0.5 hover:shadow-md"><p className="text-sm font-semibold text-slate-500">{label}</p><p className={`mt-3 text-3xl font-black tracking-tight ${tone === "emerald" ? "text-emerald-700" : tone === "slate" ? "text-slate-600" : "text-[#101735]"}`}>{value}</p></article>)}
        </div>}
        {!bookingsLoading && !bookingsError && !bookings.length && <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm text-slate-600">No booking activity yet. Explore events to find something you’ll love.</p>}
      </section>

      <section aria-labelledby="upcoming-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-700">Made for you</p><h2 id="upcoming-heading" className="mt-1 text-xl font-black text-[#101735] sm:text-2xl">Upcoming Events</h2><p className="mt-1 text-sm text-slate-600">Discover what’s happening next.</p></div><Link to="/events" className="text-sm font-bold text-violet-700 hover:text-violet-900">View All Events →</Link></div>
        {eventsError && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><span>{eventsError}</span><button type="button" onClick={() => void loadEvents()} className="rounded-lg border border-rose-300 bg-white px-4 py-2 font-bold">Retry</button></div>}
        {eventsLoading ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <EventSkeleton key={index} />)}</div> : events.length ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{events.map((event) => <EventCard key={event.id} event={event} isAuthenticated />)}</div> : !eventsError && <div className="mt-5 rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center"><h3 className="font-bold text-[#101735]">No upcoming events right now</h3><p className="mt-1 text-sm text-slate-600">Check back soon or browse all events.</p><Link to="/events" className="mt-4 inline-flex rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Browse Events</Link></div>}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,.8fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Latest activity</p><h2 className="mt-1 text-lg font-black text-[#101735]">Recent Bookings</h2></div><Link to="/customer/bookings" className="text-sm font-bold text-violet-700">All bookings →</Link></div>
          {bookingsLoading ? <div role="status" className="mt-4 h-32 animate-pulse rounded-xl bg-slate-100" /> : bookingsError ? <p className="mt-4 text-sm text-slate-600">Recent bookings are unavailable.</p> : recentBookings.length ? <div className="mt-3 divide-y divide-slate-100">{recentBookings.map((booking) => <Link key={booking.id} to={`/customer/bookings/${encodeURIComponent(booking.id)}`} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-2 hover:bg-slate-50"><div className="min-w-0"><p className="truncate text-sm font-bold text-[#101735]">{booking.event?.title ?? "Event details unavailable"}</p><p className="mt-1 truncate text-xs text-slate-500">{booking.reference} · {dateTime.format(new Date(booking.bookedAt))}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${booking.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{booking.status}</span><span className="text-sm font-black text-[#101735]">{money.format(booking.totalPrice)}</span></div></Link>)}</div> : <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-7 text-center"><p className="font-bold text-[#101735]">No booking activity yet</p><p className="mt-1 text-sm text-slate-600">Your reservations will appear here.</p><Link to="/events" className="mt-3 inline-flex font-bold text-violet-700">Explore Events →</Link></div>}
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Personalize your discovery</p><h2 className="mt-1 text-lg font-black text-[#101735]">Browse Categories</h2></div><Link to="/events" className="text-sm font-bold text-violet-700">All events →</Link></div>
          {categoriesError && <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{categoriesError}<button type="button" onClick={() => void loadCategories()} className="ml-2 font-bold underline">Retry</button></div>}
          {categoriesLoading ? <div role="status" className="mt-4 h-12 animate-pulse rounded-xl bg-slate-100" /> : categories.length ? <div className="mt-4 flex flex-wrap gap-2">{categories.map((category) => <Link key={category.id} to={`/events?categoryId=${encodeURIComponent(category.id)}`} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800">{category.name}</Link>)}</div> : !categoriesError && <p className="mt-4 text-sm text-slate-600">Categories will appear here when available.</p>}
        </article>
      </section>
    </div>
  </main>;
}
