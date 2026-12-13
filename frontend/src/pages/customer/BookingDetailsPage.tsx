import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { bookingService, type CustomerBooking } from "../../services/bookingService";
import { getErrorMessage } from "../../services/authService";
import CustomerHeader from "../../components/customer/CustomerHeader";
import CancelBookingDialog from "../../components/customer/CancelBookingDialog";
import BookingTicket from "../../components/customer/BookingTicket";
import { useAuth } from "../../hooks/useAuth";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "short" });
function statusStyle(status: string) {
  if (status === "CONFIRMED") return "bg-emerald-50 text-emerald-800";
  if (status === "CANCELLED" || status === "EXPIRED") return "bg-slate-100 text-slate-700";
  return "bg-amber-50 text-amber-800";
}

export default function BookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState<CustomerBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [success, setSuccess] = useState("");

  const loadBooking = useCallback(async () => {
    setLoading(true); setError(""); setNotFound(false); setBooking(null);
    try { setBooking(await bookingService.getMine(bookingId)); }
    catch (reason) {
      const status = typeof reason === "object" && reason !== null && "response" in reason ? (reason as { response?: { status?: number } }).response?.status : undefined;
      if (status === 404) setNotFound(true); else setError(getErrorMessage(reason));
    } finally { setLoading(false); }
  }, [bookingId]);
  useEffect(() => { void loadBooking(); }, [loadBooking]);

  const cancelBooking = async () => {
    if (!booking || cancelling) return;
    setCancelling(true); setCancelError(""); setSuccess("");
    try {
      await bookingService.cancelMine(booking.id);
      setCancelDialogOpen(false);
      setSuccess(`Booking ${booking.reference} was cancelled.`);
      await loadBooking();
    } catch (reason) { setCancelError(getErrorMessage(reason)); }
    finally { setCancelling(false); }
  };

  const ticketQuantity = booking?.tickets.reduce((sum, ticket) => sum + ticket.quantity, 0) ?? 0;
  const canCancel = booking?.status === "CONFIRMED" && booking.ticketStatus !== "CHECKED_IN" && Boolean(booking.event) && new Date(booking.event!.startsAt).getTime() > Date.now();

  return <main className="min-h-screen bg-slate-50 text-slate-900"><CustomerHeader />
    {loading && <section role="status" aria-label="Loading booking details" className="mx-auto max-w-4xl animate-pulse px-5 py-12"><div className="h-10 w-1/2 rounded bg-slate-200"/><div className="mt-6 h-72 rounded-3xl bg-slate-200"/></section>}
    {!loading && error && <section className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="text-3xl font-black text-[#101735]">Booking details unavailable</h1><p role="alert" className="mt-3 text-rose-700">{error}</p><button type="button" onClick={() => void loadBooking()} className="mt-6 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Retry</button></section>}
    {!loading && !error && notFound && <section className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="text-3xl font-black text-[#101735]">Booking not found</h1><p className="mt-3 text-slate-600">This booking may not exist or may not belong to your account.</p><Link to="/customer/bookings" className="mt-6 inline-flex rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Back to My Bookings</Link></section>}
    {!loading && !error && booking && <section className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
      {success && <p role="status" aria-live="polite" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{success}</p>}
      <Link to="/customer/bookings" className="text-sm font-bold text-violet-800">← Back to My Bookings</Link>
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          {booking.event?.bannerUrl && <img src={booking.event.bannerUrl} alt={`${booking.event.title} event banner`} className="h-56 w-full object-cover sm:h-72"/>}
          <div className="p-6 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-violet-50 px-3 py-1 text-sm font-bold text-violet-800">{booking.event?.category || "Event"}</span><span className={`rounded-full px-3 py-1 text-sm font-bold ${statusStyle(booking.status)}`}>{booking.status}</span></div>
            <h1 className="mt-4 text-3xl font-black tracking-tight text-[#101735] sm:text-4xl">{booking.event?.title ?? "Event details unavailable"}</h1>
            <p className="mt-4 font-semibold text-slate-800">{booking.event ? dateTime.format(new Date(booking.event.startsAt)) : "Event date unavailable"}</p>
            <p className="mt-1 text-slate-600">{booking.event?.venue.name || "Venue unavailable"}{booking.event?.venue.city ? ` · ${booking.event.venue.city}` : ""}</p>
            {booking.event?.venue.address && <p className="mt-1 text-sm text-slate-500">{booking.event.venue.address}</p>}
            <h2 className="mt-7 text-lg font-black text-[#101735]">About the event</h2><p className="mt-2 whitespace-pre-line leading-7 text-slate-700">{booking.event?.description || "Event description is unavailable."}</p>
          </div>
        </article>
        <aside className="h-fit rounded-3xl border border-violet-100 bg-white p-6 shadow-lg shadow-indigo-950/5">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-500">Booking reference</p><p className="mt-1 break-all font-mono text-lg font-black text-[#101735]">{booking.reference}</p><p className="mt-1 text-sm text-slate-500">Booked {dateTime.format(new Date(booking.bookedAt))}</p>
          <div className="mt-5 rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Booked for</p><p className="mt-1 text-sm font-bold text-[#101735]">{user?.name ?? "Customer"}</p>{user?.email && <p className="mt-0.5 break-all text-xs text-slate-600">{user.email}</p>}</div>
          <div className="mt-6 space-y-4 border-y border-slate-100 py-5">{booking.tickets.map((ticket) => <div key={ticket.id} className="flex justify-between gap-4 text-sm"><div><p className="font-bold text-slate-800">{ticket.ticketName}</p><p className="mt-1 text-slate-500">{ticket.quantity} × {money.format(ticket.unitPriceMinor / 100)}</p>{ticket.seatId && <p className="mt-1 text-slate-500">Seat {ticket.seatId}</p>}</div><p className="font-bold text-slate-800">{money.format(ticket.totalPriceMinor / 100)}</p></div>)}
            <div className="flex justify-between text-sm text-slate-600"><span>Subtotal</span><span>{money.format(booking.subtotalMinor / 100)}</span></div>
            {booking.discountMinor > 0 && <div className="flex justify-between text-sm text-slate-600"><span>Discount</span><span>−{money.format(booking.discountMinor / 100)}</span></div>}
            {booking.taxMinor > 0 && <div className="flex justify-between text-sm text-slate-600"><span>Tax</span><span>{money.format(booking.taxMinor / 100)}</span></div>}
          </div>
          <div className="mt-5 flex justify-between text-lg font-black text-[#101735]"><span>Total</span><span>{money.format(booking.totalMinor / 100)}</span></div>
          {canCancel && <button type="button" onClick={() => { setCancelDialogOpen(true); setCancelError(""); }} className="mt-6 w-full rounded-xl border border-rose-200 px-4 py-3 font-bold text-rose-700 hover:bg-rose-50">Cancel Booking</button>}
          <Link to="/events" className="mt-3 inline-flex w-full justify-center rounded-xl bg-violet-700 px-4 py-3 font-bold text-white hover:bg-violet-800">Explore Events</Link>
        </aside>
      </div>
      {booking.status === "CONFIRMED" || booking.status === "CANCELLED" ? <div className="mt-6"><h2 className="mb-3 text-xl font-black text-[#101735]">Ticket</h2><BookingTicket bookingId={booking.id} reference={booking.reference} eventName={booking.event?.title} startsAt={booking.event?.startsAt} venue={[booking.event?.venue.name, booking.event?.venue.city].filter(Boolean).join(", ")} ticketQuantity={ticketQuantity} totalMinor={booking.totalMinor} customerName={user?.name} customerEmail={user?.email} /></div> : null}
    </section>}
    {cancelDialogOpen && booking && <CancelBookingDialog eventName={booking.event?.title ?? "this event"} quantity={ticketQuantity} busy={cancelling} error={cancelError} onKeep={() => setCancelDialogOpen(false)} onConfirm={() => void cancelBooking()} />}
  </main>;
}
