import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type OrganizerCheckIn, type OrganizerTicketSummary, type TicketVerification } from "../../services/workflowService";
import { useAuth } from "../../hooks/useAuth";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const pageSize = 10;

function apiMessage(error: unknown) {
  const message = getErrorMessage(error);
  const labels: Record<string, string> = {
    INVALID_TICKET: "This QR code or ticket token is not valid.",
    ALREADY_CHECKED_IN: "This booking has already been checked in.",
    CANCELLED: "This booking was cancelled and its ticket is invalid.",
    UNAUTHORIZED_EVENT: "This booking belongs to an event outside your organizer account.",
    EVENT_STARTED: "Check-in is closed because this event has started.",
  };
  return labels[message] ?? message;
}

export default function OrganizerTicketsPage() {
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const scanLock = useRef(false);
  const [summary, setSummary] = useState<OrganizerTicketSummary | null>(null);
  const [history, setHistory] = useState<OrganizerCheckIn[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [token, setToken] = useState("");
  const [result, setResult] = useState<TicketVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const [stats, records] = await Promise.all([
        workflowApi.organizerTicketSummary(),
        workflowApi.organizerCheckIns({ q: query || undefined, page, limit: pageSize }),
      ]);
      setSummary(stats); setHistory(records.data); setHistoryTotal(records.pagination.total);
    } catch (reason) { setLoadError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [page, query]);
  useEffect(() => { void load(); }, [load]);

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop(); controlsRef.current = null; setCameraOn(false);
  }, []);
  useEffect(() => () => { controlsRef.current?.stop(); }, []);

  const verify = useCallback(async (value = token) => {
    const clean = value.trim();
    if (!clean || scanLock.current) return;
    scanLock.current = true; setBusy(true); setError(""); setResult(null);
    try {
      const checked = await workflowApi.verifyTicket(clean);
      setResult(checked); setToken(""); stopCamera(); await load();
    } catch (reason) { setError(apiMessage(reason)); }
    finally { setBusy(false); scanLock.current = false; }
  }, [load, stopCamera, token]);

  const startCamera = async () => {
    if (!videoRef.current || cameraOn) return;
    setError("");
    try {
      const reader = new BrowserQRCodeReader();
      controlsRef.current = await reader.decodeFromVideoDevice(undefined, videoRef.current, (decoded) => {
        if (decoded && !scanLock.current) { const value = decoded.getText(); stopCamera(); void verify(value); }
      });
      setCameraOn(true);
    } catch (reason) {
      setError(reason instanceof Error && reason.name === "NotAllowedError" ? "Camera permission was denied. Enter the ticket token manually instead." : `Camera unavailable. ${getErrorMessage(reason)}`);
      setCameraOn(false);
    }
  };

  const applySearch = (event: FormEvent) => { event.preventDefault(); setPage(1); setQuery(search.trim()); };
  const pages = Math.max(1, Math.ceil(historyTotal / pageSize));

  return <div className="mx-auto max-w-6xl space-y-7">
    <header><p className="text-sm font-bold uppercase tracking-[.16em] text-violet-700">Organizer workspace</p><h1 className="mt-2 text-3xl font-black tracking-tight text-[#101735] sm:text-4xl">Tickets & Check-in</h1><p className="mt-2 text-slate-600">Scan one QR code to check in everyone on a booking.</p></header>
    {loadError && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800"><p>{loadError}</p><button onClick={() => void load()} className="mt-2 font-bold underline">Retry</button></div>}
    <section aria-label="Ticket statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {[
        ["Total tickets sold", summary?.totalTicketsSold], ["Total bookings", summary?.totalBookings], ["Tickets checked in", summary?.ticketsCheckedIn], ["Not checked in", summary?.ticketsNotCheckedIn], ["Cancelled bookings", summary?.cancelledBookings],
      ].map(([label, value]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-semibold text-slate-500">{label}</p><p className="mt-3 text-3xl font-black text-[#101735]">{loading ? "—" : value}</p></article>)}
    </section>

    <section className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,.95fr)]">
      <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div><h2 className="text-xl font-black text-[#101735]">Scan or enter ticket</h2><p className="mt-1 text-sm text-slate-600">A successful scan checks in the entire booking quantity.</p></div>
        <div className="mt-5 overflow-hidden rounded-2xl bg-slate-950"><video ref={videoRef} aria-label="Ticket QR camera preview" className={`${cameraOn ? "block" : "hidden"} aspect-video w-full object-cover`} muted playsInline />{!cameraOn && <div className="grid aspect-video place-items-center px-6 text-center text-sm text-slate-300">Camera is off. Allow camera access to scan QR tickets.</div>}</div>
        <div className="mt-3 flex gap-2">{!cameraOn ? <button type="button" onClick={() => void startCamera()} className="rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white hover:bg-violet-800">Start camera</button> : <button type="button" onClick={stopCamera} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700">Stop scanning</button>}<span className="self-center text-xs text-slate-500">Camera permission is requested only when scanning starts.</span></div>
        <form onSubmit={(event) => { event.preventDefault(); void verify(); }} className="mt-6 border-t border-slate-100 pt-5"><label htmlFor="ticket-token" className="text-sm font-bold text-slate-800">Manual ticket token</label><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="ticket-token" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100" placeholder="Paste the token from a QR ticket"/><button disabled={busy || !token.trim()} className="rounded-xl bg-[#101735] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Verifying…" : "Verify ticket"}</button></div></form>
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</p>}
        {result && <div role="status" className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5"><p className="font-bold text-emerald-900">Booking checked in successfully</p><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-emerald-800">Customer</dt><dd className="font-bold text-slate-900">{result.customer.name} · {result.customer.email}</dd></div><div><dt className="text-emerald-800">Booking reference</dt><dd className="font-mono font-bold text-slate-900">{result.booking.reference}</dd></div><div><dt className="text-emerald-800">Event</dt><dd className="font-bold text-slate-900">{result.event.title}</dd></div><div><dt className="text-emerald-800">Tickets on booking</dt><dd className="font-bold text-slate-900">{result.booking.ticketQuantity}</dd></div><div><dt className="text-emerald-800">Total amount</dt><dd className="font-bold text-slate-900">{money.format(result.booking.totalMinor / 100)}</dd></div><div><dt className="text-emerald-800">Checked in at</dt><dd className="font-bold text-slate-900">{dateTime.format(new Date(result.checkedAt))}</dd></div><div className="sm:col-span-2"><dt className="text-emerald-800">Venue</dt><dd className="font-bold text-slate-900">{result.event.venue?.name} · {result.event.venue?.address}, {result.event.venue?.city}</dd></div></dl></div>}
      </article>

      <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div><h2 className="text-xl font-black text-[#101735]">Check-in history</h2><p className="mt-1 text-sm text-slate-600">Bookings checked in by {user?.name ?? "your team"}.</p></div><form onSubmit={applySearch} className="mt-5 flex gap-2"><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search check-in history" placeholder="Search reference, customer, or event" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-violet-500"/><button className="rounded-xl border border-violet-200 px-4 py-2.5 text-sm font-bold text-violet-800">Search</button></form>
        {loading ? <p role="status" className="py-8 text-center text-sm text-slate-500">Loading check-in history…</p> : history.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No checked-in bookings found.</p> : <div className="mt-4 divide-y divide-slate-100">{history.map((item) => <div key={item.id} className="py-4"><p className="font-mono text-sm font-bold text-[#101735]">{item.reference}</p><p className="mt-1 text-sm font-semibold text-slate-800">{item.customer.name} · {item.event.title}</p><p className="mt-1 text-xs text-slate-500">{item.ticketQuantity} tickets{item.checkedAt ? ` · ${dateTime.format(new Date(item.checkedAt))}` : ""}</p></div>)}</div>}
        {pages > 1 && <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm"><span className="text-slate-500">Page {page} of {pages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-3 py-2 font-semibold disabled:opacity-40">Previous</button><button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-3 py-2 font-semibold disabled:opacity-40">Next</button></div></div>}
      </article>
    </section>
  </div>;
}
