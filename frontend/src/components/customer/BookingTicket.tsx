import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { bookingService, type CustomerTicket } from "../../services/bookingService";
import { getErrorMessage } from "../../services/authService";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "short" });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

interface Props {
  bookingId: string;
  reference: string;
  initialToken?: string;
  eventName?: string;
  startsAt?: string;
  venue?: string;
  ticketQuantity?: number;
  totalMinor?: number;
  customerName?: string;
  customerEmail?: string;
}

export default function BookingTicket(props: Props) {
  const [ticket, setTicket] = useState<CustomerTicket | null>(null);
  const [qrData, setQrData] = useState("");
  const [loading, setLoading] = useState(!props.initialToken);
  const [error, setError] = useState("");
  const ticketRef = useRef<HTMLElement>(null);
  const token = props.initialToken ?? ticket?.token;
  const status = props.initialToken ? "VALID" : ticket?.status;

  useEffect(() => {
    if (props.initialToken) return;
    let active = true;
    setLoading(true); setError("");
    bookingService.ticket(props.bookingId).then((result) => { if (active) setTicket(result); })
      .catch((reason) => { if (active) setError(getErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [props.bookingId, props.initialToken]);

  useEffect(() => {
    let active = true;
    if (!token || status === "CANCELLED" || status === "UNAVAILABLE") { setQrData(""); return; }
    QRCode.toDataURL(token, { width: 256, margin: 2, errorCorrectionLevel: "M" })
      .then((data) => { if (active) setQrData(data); })
      .catch(() => { if (active) setError("Ticket QR could not be rendered. Refresh the page to retry."); });
    return () => { active = false; };
  }, [token, status]);

  const eventName = props.eventName ?? ticket?.event?.title ?? "Event";
  const venue = props.venue ?? [ticket?.event?.venue?.name, ticket?.event?.venue?.city].filter(Boolean).join(", ");
  const quantity = props.ticketQuantity ?? ticket?.booking.ticketQuantity;
  const totalMinor = props.totalMinor ?? ticket?.booking.totalMinor;
  const startsAt = props.startsAt ?? ticket?.event?.startsAt;
  const visibleStatus = status ?? (loading ? "LOADING" : "UNAVAILABLE");
  const printTicket = () => {
    if (!ticketRef.current) return;
    document.body.classList.add("printing-ticket"); ticketRef.current.classList.add("active-ticket-print");
    try { window.print(); }
    finally { document.body.classList.remove("printing-ticket"); ticketRef.current.classList.remove("active-ticket-print"); }
  };

  return <section ref={ticketRef} className="print-ticket-target rounded-2xl border border-violet-100 bg-white p-5 shadow-sm" aria-label="Booking ticket">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-700">EventSphere ticket</p><h2 className="mt-1 text-xl font-black text-[#101735]">{eventName}</h2><p className="mt-1 font-mono text-sm font-bold text-slate-600">{props.reference}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${visibleStatus === "VALID" ? "bg-emerald-50 text-emerald-800" : visibleStatus === "CHECKED_IN" ? "bg-violet-50 text-violet-800" : "bg-slate-100 text-slate-700"}`}>{visibleStatus.replaceAll("_", " ")}</span></div>
    {loading && <p role="status" className="mt-4 text-sm text-slate-500">Loading ticket…</p>}
    {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
    {!loading && !error && visibleStatus === "UNAVAILABLE" && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">A QR ticket is not available for this existing booking.</p>}
    {!loading && !error && visibleStatus === "CANCELLED" && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">This booking was cancelled. Its ticket has been invalidated.</p>}
    {!loading && qrData && token && <div className="mt-5 grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center"><img src={qrData} alt={`QR ticket for booking ${props.reference}`} className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2"/><div className="space-y-2 text-sm text-slate-700"><p><span className="font-semibold">Customer:</span> {props.customerName ?? "Customer"}</p>{props.customerEmail && <p className="break-all"><span className="font-semibold">Email:</span> {props.customerEmail}</p>}<p><span className="font-semibold">Tickets:</span> {quantity ?? "—"}</p><p><span className="font-semibold">Total:</span> {totalMinor === undefined ? "—" : money.format(totalMinor / 100)}</p>{startsAt && <p><span className="font-semibold">Date:</span> {dateTime.format(new Date(startsAt))}</p>}{venue && <p><span className="font-semibold">Venue:</span> {venue}</p>}{ticket?.checkedAt && <p><span className="font-semibold">Checked in:</span> {dateTime.format(new Date(ticket.checkedAt))}</p>}<div className="flex flex-wrap gap-2 pt-2"><a href={qrData} download={`${props.reference}-ticket.png`} className="rounded-lg bg-violet-700 px-4 py-2.5 font-bold text-white hover:bg-violet-800">Download QR Code</a><button type="button" onClick={printTicket} className="rounded-lg border border-slate-300 px-4 py-2.5 font-bold text-slate-700 hover:bg-slate-50">Print Ticket</button></div></div></div>}
  </section>;
}
