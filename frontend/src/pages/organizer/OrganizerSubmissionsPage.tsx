import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { getErrorMessage } from "../../services/authService";
import { workflowApi } from "../../services/workflowService";
import { useAuth } from "../../hooks/useAuth";
import type { EventRecord } from "../../services/eventService";

const stages = ["DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED"];
const labels: Record<string, string> = { DRAFT: "Draft", PENDING_REVIEW: "Pending review", APPROVED: "Approved", PUBLISHED: "Published", REJECTED: "Rejected" };

function stageIndex(status: string) { return stages.indexOf(status); }

export default function OrganizerSubmissionsPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [retry, setRetry] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setEvents(await workflowApi.organizerEvents()); } catch (reason) { setError(getErrorMessage(reason)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (user?.organizerStatus === "APPROVED") void load(); else setLoading(false); }, [load, retry, user?.organizerStatus]);

  const submit = async (event: EventRecord) => {
    setBusyId(event.id); setError(""); setNotice("");
    try { await workflowApi.submitEvent(event.id); setNotice(`${event.title} was submitted for Admin review.`); await load(); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusyId(""); }
  };

  if (user?.organizerStatus !== "APPROVED") return <div className="mx-auto max-w-3xl"><OrganizerPageHeader eyebrow="Review workflow" title="Submission status" description="Track your organizer approval and event review progress." /><div className={`rounded-2xl border p-6 ${user?.organizerStatus === "REJECTED" ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}><h2 className="font-black text-[#101735]">{user?.organizerStatus === "REJECTED" ? "Organizer application rejected" : "Organizer approval pending"}</h2><p className="mt-2 text-sm leading-6 text-slate-700">{user?.organizerStatus === "REJECTED" ? user.rejectionReason || "Contact EventSphere support for next steps." : "Event submissions become available after your organizer account is approved."}</p><Link to="/organizer/profile" className="mt-4 inline-flex font-bold text-violet-800">View organization profile</Link></div></div>;

  return <div className="mx-auto max-w-[1380px]"><OrganizerPageHeader eyebrow="Review workflow" title="Submission status" description="Track each event from draft to publication and respond to Admin feedback." actions={<Link to="/organizer/events/new" className="rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white hover:bg-violet-800">Create Event</Link>} />
    {notice && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    {loading && <div role="status" className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl border bg-white" />)}</div>}
    {!loading && error && <div className="rounded-2xl border border-rose-200 bg-white p-6"><p role="alert" className="text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && events.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="text-xl font-black text-[#101735]">No event submissions yet</h2><p className="mt-2 text-sm text-slate-600">Create a draft event to start the review process.</p><Link to="/organizer/events/new" className="mt-5 inline-flex rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Create Event</Link></div>}
    {!loading && !error && events.length > 0 && <div className="space-y-4">{events.map((event) => {
      const status = event.status ?? event.approvalStatus ?? "DRAFT";
      const rejected = status === "REJECTED";
      const index = stageIndex(status);
      const canSubmit = ["DRAFT", "REJECTED"].includes(status);
      return <article key={event.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="grid md:grid-cols-[190px_minmax(0,1fr)]"><div className="h-40 bg-gradient-to-br from-[#211747] to-violet-700 md:h-full">{event.bannerUrl && <img src={event.bannerUrl} alt={`${event.title} banner`} className="h-full w-full object-cover" />}</div><div className="min-w-0 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">{event.category || "Event"}</p><h2 className="mt-1 text-lg font-black text-[#101735]">{event.title}</h2><p className="mt-1 text-sm text-slate-500">{new Date(event.startsAt).toLocaleString("en-IN")} · {event.venue.name}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${rejected ? "bg-rose-50 text-rose-800" : status === "PUBLISHED" ? "bg-emerald-50 text-emerald-800" : status === "PENDING_REVIEW" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{labels[status] ?? status}</span></div>
          {rejected ? <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-rose-800">Admin feedback</p><p className="mt-1 text-sm leading-6 text-rose-900">{event.rejectionReason || "No reason was provided."}</p></div> : <div className="mt-5 grid grid-cols-4 gap-2">{stages.map((stageName, stage) => <div key={stageName}><div className={`h-1.5 rounded-full ${index >= stage ? "bg-violet-600" : "bg-slate-200"}`} /><p className={`mt-2 text-[10px] font-semibold sm:text-xs ${index === stage ? "text-violet-800" : "text-slate-500"}`}>{labels[stageName]}</p></div>)}</div>}
          <div className="mt-5 flex flex-wrap gap-2"><Link to={`/organizer/events/${event.id}`} className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">View Event</Link>{canSubmit && <><Link to={`/organizer/events/${event.id}/edit`} className="rounded-lg border border-violet-200 px-3.5 py-2 text-sm font-bold text-violet-800 hover:bg-violet-50">Edit</Link><button type="button" disabled={busyId === event.id} onClick={() => void submit(event)} className="rounded-lg bg-violet-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50">{busyId === event.id ? "Submitting…" : "Submit for review"}</button></>}</div>
        </div></div></article>;
    })}</div>}
  </div>;
}
