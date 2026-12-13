import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { eventError, eventService, type EventRecord } from "../../services/eventService";
import { bookingService, type BookingConfirmation } from "../../services/bookingService";
import { getErrorMessage } from "../../services/authService";
import { eventDetailsPath } from "../../services/navigation";
import CustomerHeader from "../../components/customer/CustomerHeader";
import BookingTicket from "../../components/customer/BookingTicket";
import { useAuth } from "../../hooks/useAuth";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const fullDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "short" });
function isEligible(event: EventRecord) {
  const startsAt = new Date(event.startsAt).getTime();
  return ["APPROVED", "PUBLISHED"].includes(event.status) && event.approvalStatus === "APPROVED"
    && event.publicationStatus === "PUBLISHED" && Number.isFinite(startsAt) && startsAt > Date.now() && !event.isPast;
}
function isNotFound(error: unknown) {
  return typeof error === "object" && error !== null && "response" in error && (error as { response?: { status?: number } }).response?.status === 404;
}

export default function EventBookingPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const requestedQuantity = Number((location.state as { quantity?: unknown } | null)?.quantity);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState(Number.isInteger(requestedQuantity) && requestedQuantity > 0 ? requestedQuantity : 1);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const submitLock = useRef(false);

  const loadEvent = useCallback(async () => {
    setLoading(true); setError(""); setNotFound(false); setEvent(null); setQuantity(Number.isInteger(requestedQuantity) && requestedQuantity > 0 ? requestedQuantity : 1);
    try {
      const result = await eventService.get(id);
      if (!isEligible(result)) setNotFound(true);
      else setEvent(result);
    } catch (reason) {
      if (isNotFound(reason)) setNotFound(true);
      else setError(eventError(reason));
    } finally { setLoading(false); }
  }, [id, requestedQuantity]);
  useEffect(() => { void loadEvent(); }, [loadEvent]);

  async function confirmBooking() {
    if (!event || submitLock.current || event.availableSeats < 1 || quantity < 1 || quantity > event.availableSeats) return;
    submitLock.current = true; setSubmitting(true); setError("");
    try { setConfirmation(await bookingService.create(event.id, quantity)); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { submitLock.current = false; setSubmitting(false); }
  }

  if (loading) return <main className="min-h-screen bg-slate-50" aria-busy="true"><CustomerHeader /><div role="status" aria-label="Loading booking details" className="mx-auto max-w-5xl animate-pulse px-5 py-12"><div className="h-10 w-1/2 rounded bg-slate-200"/><div className="mt-6 h-64 rounded-3xl bg-slate-200"/></div></main>;
  if (error && !event) return <main className="min-h-screen bg-slate-50"><CustomerHeader /><section className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="text-3xl font-black text-[#101735]">Booking details unavailable</h1><p role="alert" className="mt-3 text-rose-700">{error}</p><button onClick={() => void loadEvent()} className="mt-6 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Retry</button></section></main>;
  if (notFound || !event) return <main className="min-h-screen bg-slate-50 text-center"><CustomerHeader /><section className="px-5 py-20"><h1 className="text-3xl font-black text-[#101735]">Event not found</h1><p className="mt-3 text-slate-600">This event is unavailable or no longer upcoming.</p><Link to="/events" className="mt-6 inline-flex rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Back to Explore Events</Link></section></main>;

  if (confirmation) return <main className="min-h-screen bg-slate-50 text-slate-900"><CustomerHeader /><section className="mx-auto max-w-3xl space-y-5 px-5 py-14"><div className="rounded-3xl border border-violet-100 bg-white p-7 shadow-lg shadow-indigo-950/5 sm:p-10"><p className="text-sm font-bold uppercase tracking-widest text-violet-700">Booking confirmed</p><h1 className="mt-2 text-3xl font-black text-[#101735]">Youâ€™re going to {confirmation.event.title}</h1><dl className="mt-7 grid gap-4 rounded-2xl bg-slate-50 p-5 sm:grid-cols-2"><div><dt className="text-sm text-slate-500">Booking reference</dt><dd className="mt-1 font-bold">{confirmation.reference}</dd></div><div><dt className="text-sm text-slate-500">Status</dt><dd className="mt-1 font-bold">{confirmation.status}</dd></div><div><dt className="text-sm text-slate-500">Event date</dt><dd className="mt-1 font-semibold">{fullDate.format(new Date(confirmation.event.startsAt))}</dd></div><div><dt className="text-sm text-slate-500">Venue</dt><dd className="mt-1 font-semibold">{confirmation.event.venue.name}, {confirmation.event.venue.city}</dd></div><div><dt className="text-sm text-slate-500">Tickets</dt><dd className="mt-1 font-semibold">{confirmation.ticketQuantity}</dd></div><div><dt className="text-sm text-slate-500">Total</dt><dd className="mt-1 font-semibold">{money.format(confirmation.totalPrice)}</dd></div></dl><p className="mt-4 text-sm font-semibold text-slate-700">Price per ticket: {money.format(confirmation.totalPrice / confirmation.ticketQuantity)}</p><p className="mt-2 text-xs text-slate-500">Confirmation: {confirmation.id}</p><Link to="/customer/bookings" className="mt-7 inline-flex rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800">Go to My Bookings</Link><Link to="/events" className="ml-3 mt-3 inline-flex rounded-xl border border-violet-200 px-5 py-3 font-bold text-violet-800 hover:bg-violet-50">Explore More Events</Link></div><BookingTicket bookingId={confirmation.id} reference={confirmation.reference} initialToken={confirmation.ticketToken} eventName={confirmation.event.title} startsAt={confirmation.event.startsAt} venue={`${confirmation.event.venue.name}, ${confirmation.event.venue.city}`} ticketQuantity={confirmation.ticketQuantity} totalMinor={confirmation.totalPriceMinor} customerName={user?.name} customerEmail={user?.email} /></section></main>;

  const soldOut = event.availableSeats <= 0;
  return <main className="min-h-screen bg-slate-50 text-slate-900"><CustomerHeader />
    <section className="mx-auto grid max-w-6xl gap-7 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:py-12">
      <div><Link to={eventDetailsPath(event.id)} className="text-sm font-bold text-violet-800">â† Event details</Link><h1 className="mt-4 text-3xl font-black tracking-tight text-[#101735] sm:text-4xl">Book tickets</h1><article className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">{event.bannerUrl && <img src={event.bannerUrl} alt={`${event.title} event banner`} className="h-56 w-full object-cover"/>}<div className="p-6"><p className="text-sm font-bold text-violet-700">{event.category}</p><h2 className="mt-1 text-2xl font-black text-[#101735]">{event.title}</h2><p className="mt-3 font-semibold">{fullDate.format(new Date(event.startsAt))}</p><p className="mt-1 text-slate-600">{event.venue.name} Â· {event.city}</p><p className="mt-5 text-sm leading-6 text-slate-600">{event.description}</p></div></article></div>
      <aside className="h-fit rounded-3xl border border-violet-100 bg-white p-6 shadow-lg shadow-indigo-950/5"><h2 className="text-xl font-black text-[#101735]">Your tickets</h2><p className="mt-1 text-sm text-slate-600">{event.availableSeats} seats available</p><div className="mt-6 flex items-center justify-between"><span className="font-semibold">Quantity</span><div className="flex items-center gap-3"><button type="button" aria-label="Decrease quantity" disabled={quantity <= 1 || submitting} onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="h-10 w-10 rounded-lg border border-slate-300 font-bold disabled:opacity-40">âˆ’</button><output aria-label="Ticket quantity" className="min-w-6 text-center font-bold">{quantity}</output><button type="button" aria-label="Increase quantity" disabled={quantity >= event.availableSeats || submitting} onClick={() => setQuantity((value) => Math.min(event.availableSeats, value + 1))} className="h-10 w-10 rounded-lg border border-slate-300 font-bold disabled:opacity-40">+</button></div></div><div className="mt-6 border-t border-slate-200 pt-5"><div className="flex justify-between text-sm text-slate-600"><span>{money.format(event.ticketPrice)} Ã— {quantity}</span><span>{money.format(event.ticketPrice * quantity)}</span></div><div className="mt-4 flex justify-between text-lg font-black text-[#101735]"><span>Total</span><span>{money.format(event.ticketPrice * quantity)}</span></div></div>{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}<button type="button" onClick={() => void confirmBooking()} disabled={soldOut || submitting || quantity > event.availableSeats} className="mt-6 w-full rounded-xl bg-violet-700 px-4 py-3.5 font-bold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:bg-slate-400">{soldOut ? "Sold Out" : submitting ? "Confirmingâ€¦" : "Confirm Booking"}</button><p className="mt-3 text-center text-xs leading-5 text-slate-500">No payment is collected in this phase.</p></aside>
    </section></main>;
}

