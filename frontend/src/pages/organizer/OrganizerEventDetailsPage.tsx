import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { getErrorMessage } from "../../services/authService";
import { workflowApi } from "../../services/workflowService";
import type { EventRecord } from "../../services/eventService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeStyle: "short" });

export default function OrganizerEventDetailsPage() {
  const { eventId: id = "" } = useParams();
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setEvent(await workflowApi.organizerEvent(id)); } catch (reason) { setError(getErrorMessage(reason)); } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load, retry]);

  if (loading) return <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-600">Loading event details…</div>;
  if (error || !event) return <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center"><h1 className="text-xl font-black text-[#101735]">Event details could not be loaded</h1><p role="alert" className="mt-2 text-rose-700">{error || "Event not found."}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>;

  const editable = ["DRAFT", "REJECTED"].includes(event.status);
  return <div className="mx-auto max-w-5xl"><OrganizerPageHeader eyebrow="Event workspace" title={event.title} description={`${event.category} · ${event.venue.city}`} actions={<><Link to="/organizer/events" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700">All events</Link>{editable && <Link to={`/organizer/events/${event.id}/edit`} className="rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white hover:bg-violet-800">Edit Event</Link>}<Link to={`/organizer/events/${event.id}/bookings`} className="rounded-xl border border-violet-200 px-4 py-3 text-sm font-bold text-violet-800 hover:bg-violet-50">View Bookings</Link></>} />
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"><div className="relative h-52 bg-gradient-to-br from-[#211747] via-[#45328b] to-indigo-700 sm:h-72">{event.bannerUrl && <img src={event.bannerUrl} alt={`${event.title} banner`} className="h-full w-full object-cover" />}<span className="absolute left-4 top-4 rounded-full border border-white/30 bg-[#101735]/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">{event.status.replaceAll("_", " ")}</span></div><div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_18rem]"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">{event.category}</p><h2 className="mt-2 text-2xl font-black text-[#101735]">{event.title}</h2><p className="mt-4 whitespace-pre-wrap leading-7 text-slate-600">{event.description}</p>{event.rejectionReason && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-rose-800">Admin feedback</p><p className="mt-1 text-sm text-rose-900">{event.rejectionReason}</p></div>}</div><dl className="grid content-start gap-4 rounded-2xl bg-slate-50 p-5"><div><dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Date and time</dt><dd className="mt-1 text-sm font-semibold text-[#101735]">{dateTime.format(new Date(event.startsAt))}</dd></div><div><dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Venue</dt><dd className="mt-1 text-sm font-semibold text-[#101735]">{event.venue.name}</dd><dd className="text-sm text-slate-600">{event.venue.address}, {event.venue.city}</dd></div><div><dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Ticket price</dt><dd className="mt-1 text-lg font-black text-[#101735]">{money.format(event.ticketPrice)}</dd></div><div><dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Available seats</dt><dd className="mt-1 text-sm font-bold text-[#101735]">{event.availableSeats} of {event.capacity}</dd></div></dl></div></article>
  </div>;
}
