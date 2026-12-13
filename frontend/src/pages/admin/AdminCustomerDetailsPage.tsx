import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type AdminCustomerDetails } from "../../services/workflowService";

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function AdminCustomerDetailsPage() {
  const { customerId = "" } = useParams();
  const [details, setDetails] = useState<AdminCustomerDetails | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setDetails(await workflowApi.customer(customerId, { page, limit: 10 })); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [customerId, page]);
  useEffect(() => { void load(); }, [load]);

  const suspend = Boolean(details && !details.customer.isBlocked);
  const confirmStatusChange = async () => {
    if (!details) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await workflowApi.setCustomerSuspended(details.customer.id, suspend);
      setConfirmOpen(false);
      setNotice(suspend ? "Customer account suspended. Existing bookings were preserved." : "Customer account reactivated.");
      await load();
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setSaving(false); }
  };

  return <AdminShell title="Customer details">
    <Link to="/admin/customers" className="inline-flex rounded-lg px-1 py-2 text-sm font-bold text-violet-700 hover:text-violet-900">← All customers</Link>
    {notice && <p role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
    {error && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4"><p role="alert" className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-bold text-rose-800">Retry</button></div>}
    {loading ? <div role="status" aria-label="Loading customer details" className="mt-5 h-64 animate-pulse rounded-2xl bg-white" /> : details && <>
      <section className="mt-4 flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Customer account</p><h2 className="mt-1 text-2xl font-black text-[#101735]">{details.customer.name}</h2><p className="mt-1 text-slate-600">{details.customer.email}</p><p className="mt-3 text-sm text-slate-500">Registered {details.customer.registeredAt ? dateFormat.format(new Date(details.customer.registeredAt)) : "date unavailable"}</p><span className={`mt-4 inline-flex rounded-full px-3 py-1 text-xs font-bold ${details.customer.isBlocked ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>{details.customer.accountStatus}</span></div><button type="button" onClick={() => setConfirmOpen(true)} className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white ${suspend ? "bg-rose-700 hover:bg-rose-800" : "bg-emerald-700 hover:bg-emerald-800"}`}>{suspend ? "Suspend customer" : "Reactivate customer"}</button></section>
      <section aria-label="Booking summary" className="mt-5 grid gap-3 sm:grid-cols-3">{[["Total bookings", details.bookingSummary.totalBookings], ["Confirmed", details.bookingSummary.confirmedBookings], ["Cancelled", details.bookingSummary.cancelledBookings]].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-semibold text-slate-500">{label}</p><p className="mt-2 text-3xl font-black text-[#101735]">{value}</p></article>)}</section>
      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-lg font-black text-[#101735]">Booking history</h2><p className="mt-1 text-sm text-slate-500">Bookings remain available here regardless of account status.</p></div>
        {details.bookingHistory.length ? <div className="divide-y divide-slate-100">{details.bookingHistory.map((booking) => <article key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="font-bold text-[#101735]">{booking.event?.title ?? "Event unavailable"}</p><p className="mt-1 text-sm text-slate-500">{booking.reference} · {booking.event?.venue.name}{booking.event?.venue.city ? `, ${booking.event.venue.city}` : ""}</p><p className="mt-1 text-xs text-slate-500">Booked {booking.bookedAt ? dateFormat.format(new Date(booking.bookedAt)) : "date unavailable"} · {booking.ticketQuantity} tickets</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${booking.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800" : booking.status === "CANCELLED" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-800"}`}>{booking.status}</span><span className="font-black text-[#101735]">{money.format(booking.totalMinor / 100)}</span></div></article>)}</div> : <div className="px-5 py-10 text-center text-sm text-slate-500">No bookings for this customer yet.</div>}
        {details.pagination.pages > 1 && <div className="flex items-center justify-center gap-4 border-t p-4"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-4 py-2 font-semibold disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {details.pagination.pages}</span><button type="button" disabled={page >= details.pagination.pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-4 py-2 font-semibold disabled:opacity-40">Next</button></div>}
      </section>
    </>}
    {confirmOpen && details && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4"><section role="dialog" aria-modal="true" aria-labelledby="customer-status-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 id="customer-status-title" className="text-xl font-black text-[#101735]">{suspend ? "Suspend this customer?" : "Reactivate this customer?"}</h2><p className="mt-3 text-sm leading-6 text-slate-600">{suspend ? <>This will suspend <strong>{details.customer.name}</strong> and sign out their existing sessions. Their {details.bookingSummary.totalBookings} booking records will be kept.</> : <>This will reactivate <strong>{details.customer.name}</strong> so they can sign in again.</>}</p><div className="mt-6 flex justify-end gap-3"><button type="button" disabled={saving} onClick={() => setConfirmOpen(false)} className="rounded-xl border px-4 py-2.5 font-semibold">Keep account</button><button type="button" disabled={saving} onClick={() => void confirmStatusChange()} className="rounded-xl bg-violet-700 px-4 py-2.5 font-bold text-white disabled:opacity-50">{saving ? "Saving…" : suspend ? "Confirm suspension" : "Confirm reactivation"}</button></div></section></div>}
  </AdminShell>;
}
