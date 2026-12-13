import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { bookingService, type CustomerBooking } from "../../services/bookingService";
import { getErrorMessage } from "../../services/authService";
import CustomerHeader from "../../components/customer/CustomerHeader";
import CancelBookingDialog from "../../components/customer/CancelBookingDialog";
import BookingTicket from "../../components/customer/BookingTicket";
import { useAuth } from "../../hooks/useAuth";

type BookingTab = "upcoming" | "completed" | "cancelled";
const tabs: Array<{ id: BookingTab; label: string }> = [
  { id: "upcoming", label: "Upcoming" }, { id: "completed", label: "Completed" }, { id: "cancelled", label: "Cancelled" },
];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

function tabFor(booking: CustomerBooking, now: number): BookingTab {
  if (["CANCELLED", "EXPIRED"].includes(booking.status)) return "cancelled";
  if (booking.event && new Date(booking.event.endsAt).getTime() <= now) return "completed";
  return "upcoming";
}

function statusStyle(status: string) {
  if (status === "CONFIRMED") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  if (status === "CANCELLED" || status === "EXPIRED") return "bg-slate-100 text-slate-700 ring-slate-200";
  return "bg-amber-50 text-amber-800 ring-amber-200";
}
function ticketQuantity(booking: CustomerBooking) { return booking.tickets.reduce((sum, item) => sum + item.quantity, 0); }
function canCancel(booking: CustomerBooking, now: number) {
  return booking.status === "CONFIRMED" && booking.ticketStatus !== "CHECKED_IN" && Boolean(booking.event) && new Date(booking.event!.startsAt).getTime() > now;
}

export default function BookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [tab, setTab] = useState<BookingTab>("upcoming");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<CustomerBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [success, setSuccess] = useState("");

  const loadBookings = useCallback(async () => {
    setLoading(true); setError("");
    try { setBookings(await bookingService.listMine()); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadBookings(); }, [loadBookings]);

  const cancelSelectedBooking = async () => {
    if (!selectedBooking || cancelling) return;
    setCancelling(true); setCancelError(""); setSuccess("");
    try {
      await bookingService.cancelMine(selectedBooking.id);
      setSelectedBooking(null);
      setSuccess(`Booking ${selectedBooking.reference} was cancelled.`);
      await loadBookings();
    } catch (reason) { setCancelError(getErrorMessage(reason)); }
    finally { setCancelling(false); }
  };

  const filtered = useMemo(() => bookings.filter((booking) => tabFor(booking, Date.now()) === tab), [bookings, tab]);
  const hasNoBookings = !loading && !error && bookings.length === 0;

  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <CustomerHeader />
    <section className="mx-auto max-w-7xl px-5 py-8 sm:py-10 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[.16em] text-violet-700">Your tickets</p><h1 className="mt-2 text-3xl font-black tracking-tight text-[#101735] sm:text-4xl">My Bookings</h1><p className="mt-2 text-slate-600">All your EventSphere reservations in one place.</p></div><Link to="/events" className="inline-flex items-center justify-center rounded-xl bg-violet-700 px-5 py-3 font-bold text-white shadow-sm hover:bg-violet-800">Explore Events</Link></div>
      {success && <p role="status" aria-live="polite" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{success}</p>}

      <div role="tablist" aria-label="Booking status" className="mt-8 flex gap-2 overflow-x-auto border-b border-slate-200">
        {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-bold transition ${tab === item.id ? "border-violet-700 text-violet-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{item.label}<span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{bookings.filter((booking) => tabFor(booking, Date.now()) === item.id).length}</span></button>)}
      </div>

      {loading && <div aria-busy="true" className="grid gap-4 py-7 md:grid-cols-2"><div role="status" aria-label="Loading bookings" className="h-52 animate-pulse rounded-2xl bg-slate-200"/><div className="h-52 animate-pulse rounded-2xl bg-slate-200"/></div>}
      {!loading && error && <div className="mx-auto max-w-2xl py-16 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-xl text-rose-700" aria-hidden="true">!</div><h2 className="mt-4 text-2xl font-black text-[#101735]">Bookings could not be loaded</h2><p role="alert" className="mt-2 text-rose-700">{error}</p><button type="button" onClick={() => void loadBookings()} className="mt-5 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800">Retry</button></div>}
      {hasNoBookings && <div className="mt-8 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm sm:px-10"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-2xl text-violet-700" aria-hidden="true">♪</div><h2 className="mt-5 text-2xl font-black text-[#101735]">No booking activity yet</h2><p className="mx-auto mt-2 max-w-md text-slate-600">When you book tickets, your event details and booking references will appear here.</p><Link to="/events" className="mt-6 inline-flex rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800">Explore Events</Link></div>}
      {!loading && !error && bookings.length > 0 && filtered.length === 0 && <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><h2 className="text-xl font-bold text-[#101735]">No {tab} bookings</h2><p className="mt-2 text-slate-600">Your {tab} ticket bookings will show up here.</p>{tab === "upcoming" && <Link to="/events" className="mt-5 inline-flex font-bold text-violet-700 hover:text-violet-900">Find an event <span aria-hidden="true" className="ml-1">→</span></Link>}</div>}

      {!loading && !error && filtered.length > 0 && <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{filtered.map((booking) => <article key={booking.id} className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
        <div className="relative h-44 bg-gradient-to-br from-[#171333] via-[#45328b] to-[#312e81]">{booking.event?.bannerUrl && <img src={booking.event.bannerUrl} alt={`${booking.event.title} event banner`} className="h-full w-full object-cover"/>}<span className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusStyle(booking.status)}`}>{booking.status}</span></div>
        <div className="flex flex-1 flex-col p-5"><div className="flex items-center justify-between gap-3"><span className="text-xs font-bold uppercase tracking-wide text-violet-700">{booking.event?.category || "Event"}</span><span className="text-xs text-slate-500">{booking.tickets.reduce((sum, item) => sum + item.quantity, 0)} {booking.tickets.reduce((sum, item) => sum + item.quantity, 0) === 1 ? "ticket" : "tickets"}</span></div>
          <h2 className="mt-2 line-clamp-2 text-xl font-black text-[#101735]">{booking.event?.title ?? "Event details unavailable"}</h2>
          <p className="mt-3 text-sm font-semibold text-slate-800">{booking.event ? dateTime.format(new Date(booking.event.startsAt)) : "Event date unavailable"}</p>
          <p className="mt-1 truncate text-sm text-slate-600">{booking.event?.venue.name || "Venue unavailable"}{booking.event?.venue.city ? ` · ${booking.event.venue.city}` : ""}</p>
          <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4"><div className="min-w-0"><p className="text-xs text-slate-500">Reference</p><p className="truncate font-mono text-sm font-bold text-slate-800">{booking.reference}</p></div><p className="shrink-0 text-lg font-black text-[#101735]">{money.format(booking.totalPrice)}</p></div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2"><Link to={`/customer/bookings/${encodeURIComponent(booking.id)}`} className="inline-flex items-center justify-center rounded-xl border border-violet-200 px-4 py-3 text-sm font-bold text-violet-800 hover:bg-violet-50">{booking.status === "CONFIRMED" ? "View Ticket" : "View Details"}</Link>{canCancel(booking, Date.now()) && <button type="button" onClick={() => { setSelectedBooking(booking); setCancelError(""); }} className="rounded-xl border border-rose-200 px-4 py-3 text-sm font-bold text-rose-700 hover:bg-rose-50">Cancel Booking</button>}</div>
          {booking.status === "CONFIRMED" && <div className="mt-4"><p className="mb-2 text-xs font-bold text-slate-500">Ticket status: {booking.ticketStatus === "CHECKED_IN" ? "Checked In" : booking.ticketStatus === "VALID" ? "Valid" : booking.ticketStatus === "REVOKED" ? "Cancelled" : "Unavailable"}</p><BookingTicket bookingId={booking.id} reference={booking.reference} eventName={booking.event?.title} startsAt={booking.event?.startsAt} venue={[booking.event?.venue.name, booking.event?.venue.city].filter(Boolean).join(", ")} ticketQuantity={ticketQuantity(booking)} totalMinor={booking.totalMinor} customerName={user?.name} customerEmail={user?.email} /></div>}
        </div>
      </article>)}</div>}
    </section>
    {selectedBooking && <CancelBookingDialog eventName={selectedBooking.event?.title ?? "this event"} quantity={ticketQuantity(selectedBooking)} busy={cancelling} error={cancelError} onKeep={() => setSelectedBooking(null)} onConfirm={() => void cancelSelectedBooking()} />}
  </main>;
}
