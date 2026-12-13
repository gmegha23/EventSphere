import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import type { UserRole } from "../../services/authService";
import { eventError, eventService, type EventRecord } from "../../services/eventService";
import { Link as RouterLink } from "react-router-dom";
import CustomerHeader from "../../components/customer/CustomerHeader";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const fullDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "short" });
const shortDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const dashboardPaths: Record<UserRole, string> = { CUSTOMER: "/customer/dashboard", ORGANIZER: "/organizer/dashboard", ADMIN: "/admin/dashboard" };

function isPublicUpcomingEvent(event: EventRecord): boolean {
  const startsAt = new Date(event.startsAt).getTime();
  return ["APPROVED", "PUBLISHED"].includes(event.status)
    && event.approvalStatus === "APPROVED"
    && event.publicationStatus === "PUBLISHED"
    && Number.isFinite(startsAt)
    && startsAt > Date.now()
    && !event.isPast;
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "response" in error
    && (error as { response?: { status?: number } }).response?.status === 404;
}

export default function CustomerEventDetailsPage() {
  const { id = "" } = useParams();
  const { user, logout } = useAuth();
  const showCustomerHeader = user?.role === "CUSTOMER";
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(1);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotFound(false);
    setEvent(null);
    try {
      const record = await eventService.get(id);
      if (isPublicUpcomingEvent(record)) setEvent(record);
      else setNotFound(true);
    } catch (reason) {
      if (isNotFound(reason)) setNotFound(true);
      else setError(eventError(reason));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void loadEvent(); }, [loadEvent]);

  if (loading) return <main className="min-h-screen bg-slate-50" aria-busy="true">{showCustomerHeader ? <CustomerHeader /> : <header className="h-[73px] bg-[#101735]" />}<div role="status" aria-label="Loading event details" className="mx-auto max-w-7xl animate-pulse px-5 py-7 lg:px-8"><div className="h-52 rounded-3xl bg-slate-200 sm:h-64" /><div className="mt-6 h-7 w-2/3 rounded bg-slate-200" /><div className="mt-4 h-28 rounded-2xl bg-slate-100" /></div></main>;

  if (error) return <main className="min-h-screen bg-slate-50 text-slate-900">{showCustomerHeader ? <CustomerHeader /> : <header className="bg-[#101735] px-5 py-5 text-white"><Link to="/" className="text-xl font-black">Event<span className="text-violet-300">Sphere</span></Link></header>}<section className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="text-3xl font-black text-[#101735]">Event details unavailable</h1><p role="alert" className="mt-3 text-rose-700">{error}</p><div className="mt-6 flex flex-wrap justify-center gap-3"><button type="button" onClick={() => void loadEvent()} className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800">Retry</button><Link to="/events" className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">Back to Explore Events</Link></div></section></main>;
  if (notFound || !event) return <main className="min-h-screen bg-slate-50 text-slate-900">{showCustomerHeader ? <CustomerHeader /> : <header className="bg-[#101735] px-5 py-5 text-white"><Link to="/" className="text-xl font-black">Event<span className="text-violet-300">Sphere</span></Link></header>}<section className="mx-auto max-w-3xl px-5 py-20 text-center"><p className="text-sm font-bold uppercase tracking-[.16em] text-violet-700">Event unavailable</p><h1 className="mt-2 text-3xl font-black text-[#101735]">Event not found</h1><p className="mt-3 text-slate-600">This event is unavailable or is no longer upcoming.</p><Link to="/events" className="mt-6 inline-flex rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800">Back to Explore Events</Link></section></main>;

  const soldOut = event.isSoldOut || event.availableSeats <= 0;
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    {showCustomerHeader ? <CustomerHeader /> : <header className="border-b border-white/10 bg-[#101735] text-white"><nav aria-label="Main navigation" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
      <Link to="/" className="text-2xl font-black tracking-tight">Event<span className="text-violet-300">Sphere</span></Link>
      <div className="flex items-center gap-4 text-sm font-semibold sm:gap-6"><Link to="/" className="text-slate-200 hover:text-white">Home</Link><Link to="/events" className="text-violet-200">Explore Events</Link>{user ? <details className="relative"><summary className="cursor-pointer list-none rounded-lg border border-white/20 px-3 py-2">{user.name}</summary><div className="absolute right-0 z-20 mt-2 min-w-44 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl"><Link to={dashboardPaths[user.role]} className="block rounded-lg px-3 py-2 hover:bg-slate-50">Dashboard</Link><button type="button" onClick={() => void logout()} className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50">Sign out</button></div></details> : <><Link to="/login" className="text-slate-200 hover:text-white">Sign In</Link><Link to="/register" className="rounded-lg bg-violet-700 px-4 py-2.5 hover:bg-violet-800">Register</Link></>}</div>
    </nav></header>}

    <article className="mx-auto max-w-7xl px-5 py-6 sm:py-8 lg:px-8">
      <Link to="/events" className="inline-flex items-center gap-2 text-sm font-bold text-violet-800 hover:text-violet-950"><span aria-hidden="true">←</span> Back to Explore Events</Link>
      <section aria-label="Event hero" className="relative mt-5 aspect-[16/7] max-h-[360px] min-h-[190px] overflow-hidden rounded-3xl bg-gradient-to-br from-[#171333] via-[#45328b] to-[#312e81] shadow-sm">
        {event.bannerUrl && <img src={event.bannerUrl} alt={`${event.title} event banner`} className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#101735]/80 via-[#101735]/10 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 sm:bottom-7 sm:left-7 sm:right-7"><span className="rounded-full bg-white/95 px-4 py-2 text-sm font-bold text-indigo-950 shadow">{event.category}</span><p className="rounded-full bg-[#101735]/80 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm">{shortDate.format(new Date(event.startsAt))}</p></div>
      </section>

      <div className="grid gap-7 py-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 lg:py-9">
        <div className="min-w-0">
          <p className="text-sm font-bold text-violet-700">{fullDate.format(new Date(event.startsAt))}</p>
          <h1 className="mt-3 text-3xl font-black leading-tight tracking-tight text-[#101735] sm:text-4xl lg:text-5xl">{event.title}</h1>
          <section aria-label="Event location" className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 sm:p-6">
            <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Venue</p><p className="mt-1 font-bold text-slate-900">{event.venue.name}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Location</p><p className="mt-1 font-semibold text-slate-800">{event.city}</p><p className="text-sm leading-6 text-slate-600">{event.address}</p></div>
          </section>
          <section aria-labelledby="about-event-heading" className="mt-8"><h2 id="about-event-heading" className="text-xl font-black text-[#101735]">About this event</h2><p className="mt-3 whitespace-pre-line leading-7 text-slate-700">{event.description}</p></section>
        </div>

        <aside aria-label="Ticket information" className="h-fit rounded-2xl border border-violet-100 bg-white p-5 shadow-lg shadow-indigo-950/5 lg:sticky lg:top-6 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-500">Ticket price</p>
          <p className="mt-1 text-3xl font-black text-[#101735]">{money.format(event.ticketPrice)}</p>
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3"><span className="text-sm text-slate-600">Available seats</span><span className={`text-sm font-bold ${soldOut ? "text-rose-700" : "text-emerald-700"}`}>{soldOut ? "Sold Out" : event.availableSeats}</span></div>
          <p className="mt-4 text-sm text-slate-600">{fullDate.format(new Date(event.startsAt))}</p>
          <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3"><span className="text-sm font-semibold text-slate-700">Tickets</span><div className="flex items-center gap-3"><button type="button" aria-label="Decrease ticket quantity" disabled={soldOut || quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 font-bold disabled:opacity-40">−</button><output aria-label="Ticket quantity" className="min-w-5 text-center font-bold">{quantity}</output><button type="button" aria-label="Increase ticket quantity" disabled={soldOut || quantity >= event.availableSeats} onClick={() => setQuantity((value) => Math.min(event.availableSeats, value + 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 font-bold disabled:opacity-40">+</button></div></div>
          <div className="mt-4 flex justify-between text-sm text-slate-600"><span>{money.format(event.ticketPrice)} × {quantity}</span><span className="font-bold text-slate-900">{money.format(event.ticketPrice * quantity)}</span></div>
          {soldOut ? <button type="button" disabled className="mt-5 w-full cursor-not-allowed rounded-xl bg-slate-500 px-4 py-3.5 font-bold text-white">Sold Out</button> : <RouterLink state={{ quantity }} to={`/events/${encodeURIComponent(event.id)}/book`} className="mt-5 block w-full rounded-xl bg-violet-700 px-4 py-3.5 text-center font-bold text-white hover:bg-violet-800">Book Tickets</RouterLink>}
        </aside>
      </div>
    </article>
  </main>;
}
