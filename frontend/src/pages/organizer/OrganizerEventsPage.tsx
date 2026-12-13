import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { getErrorMessage } from "../../services/authService";
import { eventService, type EventCategory, type EventRecord } from "../../services/eventService";
import { workflowApi } from "../../services/workflowService";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const states = ["DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED", "REJECTED"];

function badge(status: string, publication = false) {
  if (status === "PUBLISHED") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  if (status === "PENDING_REVIEW") return "bg-amber-50 text-amber-800 ring-amber-200";
  if (status === "REJECTED") return "bg-rose-50 text-rose-800 ring-rose-200";
  return publication && status === "UNPUBLISHED" ? "bg-slate-100 text-slate-600 ring-slate-200" : "bg-violet-50 text-violet-800 ring-violet-200";
}

export default function OrganizerEventsPage() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setEvents(await workflowApi.organizerEvents()); } catch (reason) { setError(getErrorMessage(reason)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, retry]);
  useEffect(() => { eventService.categories().then(setCategories).catch((reason) => setCategoryError(getErrorMessage(reason))); }, []);

  const visibleEvents = useMemo(() => events.filter((event) => {
    const matchesText = `${event.title} ${event.code} ${event.venue.name}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesCategory = !category || event.categoryId === category;
    const matchesStatus = !status || event.status === status || event.approvalStatus === status || event.publicationStatus === status;
    return matchesText && matchesCategory && matchesStatus;
  }), [events, search, category, status]);

  const submit = async (event: EventRecord) => {
    setNotice(""); setError("");
    try { await workflowApi.submitEvent(event.id); setNotice(`“${event.title}” was submitted for Admin review.`); await load(); }
    catch (reason) { setError(getErrorMessage(reason)); }
  };
  const remove = async (event: EventRecord) => {
    if (!window.confirm(`Delete ${event.title}?`)) return;
    setNotice(""); setError("");
    try { await workflowApi.deleteOrganizerEvent(event.id); setNotice("Draft event deleted."); await load(); }
    catch (reason) { setError(getErrorMessage(reason)); }
  };

  return <div className="mx-auto max-w-[1380px]">
    <OrganizerPageHeader eyebrow="Your workspace" title="My Events" description="Create events, prepare submissions, and keep track of audience and inventory." actions={<Link to="/organizer/events/new" className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-violet-800"><span aria-hidden="true">＋</span>Create Event</Link>} />
    {notice && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    {error && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4"><p role="alert" className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-bold text-rose-800">Retry</button></div>}

    <section aria-label="Search and filter events" className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(14rem,1fr)_12rem_12rem]"><label className="text-xs font-bold text-slate-600">Search events<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Event name, code, or venue" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100" /></label><label className="text-xs font-bold text-slate-600">Category<select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{categoryError && <span className="mt-1 block font-normal text-rose-700">Category filter unavailable.</span>}</label><label className="text-xs font-bold text-slate-600">Status<select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All statuses</option>{states.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label></section>

    {loading && <div role="status" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-[390px] animate-pulse rounded-2xl border bg-white" />)}</div>}
    {!loading && !error && visibleEvents.length === 0 && <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><span aria-hidden="true" className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-violet-50 text-xl font-bold text-violet-700">◈</span><h2 className="mt-4 text-xl font-black text-[#101735]">{events.length ? "No events match these filters" : "Your event workspace is ready"}</h2><p className="mt-2 text-sm text-slate-600">{events.length ? "Try changing your search or filters." : "Create your first event draft and prepare it for Admin review."}</p>{!events.length && <Link to="/organizer/events/new" className="mt-5 inline-flex rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Create Event</Link>}</div>}
    {!loading && visibleEvents.length > 0 && <div className="grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">{visibleEvents.map((event) => {
      const editable = ["DRAFT", "REJECTED"].includes(event.status);
      const approval = event.approvalStatus ?? event.status;
      const publication = event.publicationStatus ?? "UNPUBLISHED";
      return <article key={event.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_5px_18px_rgba(16,23,53,.04)] transition hover:-translate-y-0.5 hover:shadow-lg">
        <div className="relative h-48 bg-gradient-to-br from-[#211747] via-[#45328b] to-indigo-700">{event.bannerUrl && <img src={event.bannerUrl} alt={`${event.title} banner`} className="h-full w-full object-cover" />}<span className="absolute left-3 top-3 rounded-full border border-white/20 bg-[#101735]/85 px-3 py-1 text-xs font-bold text-white backdrop-blur">{event.category || "Event"}</span><div className="absolute right-3 top-3 grid gap-1.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${badge(approval)}`}>Review · {approval.replaceAll("_", " ")}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${badge(publication, true)}`}>Publish · {publication}</span></div></div>
        <div className="flex flex-1 flex-col p-5"><h2 className="line-clamp-2 text-lg font-black text-[#101735]">{event.title}</h2><p className="mt-2 text-sm font-semibold text-slate-800">{dateTime.format(new Date(event.startsAt))}</p><p className="mt-1 truncate text-sm text-slate-600">{event.venue.name} · {event.venue.city}</p><div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3"><div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Ticket price</p><p className="mt-1 text-sm font-black text-[#101735]">{money.format(event.ticketPrice)}</p></div><div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Seats available</p><p className="mt-1 text-sm font-black text-[#101735]">{event.availableSeats} <span className="font-medium text-slate-500">/ {event.capacity}</span></p></div></div>
          {event.rejectionReason && <p className="mt-3 line-clamp-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800"><strong>Admin feedback:</strong> {event.rejectionReason}</p>}
          <div className="mt-auto grid grid-cols-2 gap-2 pt-5"><Link to={`/organizer/events/${event.id}`} className="rounded-lg border border-slate-200 px-3 py-2.5 text-center text-xs font-bold text-slate-700 hover:bg-slate-50">View Event</Link><Link to={`/organizer/events/${event.id}/bookings`} className="rounded-lg border border-violet-200 px-3 py-2.5 text-center text-xs font-bold text-violet-800 hover:bg-violet-50">View Bookings</Link>{editable && <><Link to={`/organizer/events/${event.id}/edit`} className="rounded-lg border border-slate-200 px-3 py-2.5 text-center text-xs font-bold text-slate-700 hover:bg-slate-50">Edit</Link><button type="button" onClick={() => void submit(event)} className="rounded-lg bg-violet-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-violet-800">Submit for Review</button><button type="button" onClick={() => void remove(event)} className="col-span-2 rounded-lg px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">Delete draft</button></>}</div>
        </div>
      </article>;
    })}</div>}
  </div>;
}
