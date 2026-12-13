import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type AdminBookingDetails } from "../../services/workflowService";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short" });
function money(amount: number, currency: string) { return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount / 100); }
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-[#101735]">{value || "—"}</dd></div>; }

export default function AdminBookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const [booking, setBooking] = useState<AdminBookingDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setBooking(await workflowApi.adminBooking(bookingId)); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [bookingId]);
  useEffect(() => { void load(); }, [load, retry]);

  return <AdminShell title="Booking details">
    <Link to="/admin/bookings" className="mb-5 inline-flex rounded-lg py-2 text-sm font-bold text-violet-700 hover:text-violet-900">← All bookings</Link>
    {loading && <div role="status" aria-label="Loading booking details" className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">Loading booking details…</div>}
    {!loading && error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center"><h2 className="font-black text-[#101735]">Booking details could not be loaded</h2><p role="alert" className="mt-2 text-sm text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && booking && <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,.8fr)]">
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Booking reference</p><h2 className="mt-2 break-all font-mono text-xl font-black text-[#101735]">{booking.reference}</h2><p className="mt-1 font-mono text-xs text-slate-400">ID {booking.id}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${booking.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : booking.status === "CANCELLED" ? "bg-slate-100 text-slate-700 ring-slate-200" : booking.status === "PENDING" ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-rose-50 text-rose-800 ring-rose-200"}`}>{booking.status}</span></div><dl className="mt-6 grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2"><Detail label="Customer" value={booking.customer.name} /><Detail label="Customer email" value={booking.customer.email} /><Detail label="Event" value={booking.event?.title ?? "Event unavailable"} /><Detail label="Event code" value={booking.event?.code ?? ""} /><Detail label="Organizer" value={booking.organizer.name} /><Detail label="Organization" value={booking.organizer.organizationName} /><Detail label="Organizer email" value={booking.organizer.email} /><Detail label="Venue" value={booking.event ? [booking.event.venue.name, booking.event.venue.address, booking.event.venue.city, booking.event.venue.country].filter(Boolean).join(", ") : "Event unavailable"} /><Detail label="Event date" value={booking.event?.startsAt ? dateTime.format(new Date(booking.event.startsAt)) : "Unavailable"} /><Detail label="Tickets" value={booking.ticketQuantity.toLocaleString()} /><Detail label="Booked on" value={booking.bookedAt ? dateTime.format(new Date(booking.bookedAt)) : "Unavailable"} /></dl></section>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-black text-[#101735]">Ticket breakdown</h2></div>{booking.tickets.length ? <div className="divide-y divide-slate-100">{booking.tickets.map((ticket, index) => <div key={`${ticket.name}-${index}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="font-bold text-[#101735]">{ticket.name}</p><p className="mt-1 text-sm text-slate-500">{ticket.quantity} × {money(ticket.unitPriceMinor, ticket.currency)}</p></div><p className="font-bold text-[#101735]">{money(ticket.totalPriceMinor, ticket.currency)}</p></div>)}</div> : <p className="p-5 text-sm text-slate-500">No ticket line items are available.</p>}</section>
      </div>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="text-lg font-black text-[#101735]">Amount summary</h2><dl className="mt-5 space-y-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-600">Subtotal</dt><dd className="font-semibold">{money(booking.subtotalMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-600">Discount</dt><dd className="font-semibold">−{money(booking.discountMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-600">Tax</dt><dd className="font-semibold">{money(booking.taxMinor, booking.currency)}</dd></div><div className="flex justify-between gap-3 border-t border-slate-100 pt-4 text-base"><dt className="font-bold text-[#101735]">Total amount</dt><dd className="font-black text-[#101735]">{money(booking.totalMinor, booking.currency)}</dd></div></dl><div className="mt-6 border-t border-slate-100 pt-5"><h3 className="text-sm font-bold text-[#101735]">Booking history</h3><dl className="mt-3 space-y-3"><Detail label="Created" value={booking.bookedAt ? dateTime.format(new Date(booking.bookedAt)) : "Unavailable"} /><Detail label="Last updated" value={booking.updatedAt ? dateTime.format(new Date(booking.updatedAt)) : "Unavailable"} /><Detail label="Current status" value={booking.status} /></dl></div><p className="mt-5 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">Admin booking views are read-only. Customer and organizer booking access remains scoped to their own accounts and events.</p></aside>
    </div>}
  </AdminShell>;
}
