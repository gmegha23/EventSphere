import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { eventService, type EventCategory, type EventInput, type EventRecord } from "../../services/eventService";
import { getErrorMessage } from "../../services/authService";
import { workflowApi } from "../../services/workflowService";

function localDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function OrganizerEventFormPage() {
  const { id } = useParams();
  const edit = Boolean(id);
  const navigate = useNavigate();
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(edit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    eventService.categories().then((rows) => { if (active) setCategories(rows); }).catch((reason) => { if (active) setError(getErrorMessage(reason)); });
    if (id) workflowApi.organizerEvent(id).then((row) => { if (active) setEvent(row); }).catch((reason) => { if (active) setError(getErrorMessage(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault(); setSaving(true); setError("");
    try {
      const form = new FormData(formEvent.currentTarget);
      const input: EventInput = {
        code: String(form.get("code")).trim(), title: String(form.get("title")).trim(), description: String(form.get("description")).trim(),
        bannerUrl: String(form.get("bannerUrl") ?? "").trim(), categoryId: String(form.get("categoryId")),
        venue: { name: String(form.get("venueName")).trim(), address: String(form.get("address")).trim(), city: String(form.get("city")).trim(), country: String(form.get("country")).trim(), timezone: String(form.get("timezone") || "Asia/Kolkata") },
        startsAt: new Date(String(form.get("startsAt"))).toISOString(), endsAt: new Date(String(form.get("endsAt"))).toISOString(),
        ticketPrice: Number(form.get("ticketPrice")), totalSeats: Number(form.get("totalSeats")), status: "DRAFT", featured: false,
      };
      const { status: _status, featured: _featured, ...editable } = input;
      const saved = edit && id ? await workflowApi.updateOrganizerEvent(id, editable) : await workflowApi.createOrganizerEvent(input);
      navigate(`/organizer/events/${saved.id}`, { replace: true });
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setSaving(false); }
  }

  if (loading) return <div role="status" className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  return <div className="mx-auto max-w-[1100px]">
    <OrganizerPageHeader eyebrow={edit ? "Event workspace" : "Build your next event"} title={edit ? "Edit event" : "Create an event"} description={edit ? "Update your draft details before resubmitting for Admin review." : "Create an event draft, then submit it for Admin review when it is ready."} actions={<Link to="/organizer/events" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">Back to My Events</Link>} />
    {error && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {!event && edit && !loading ? <div className="rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-800">This event could not be loaded. Check the event URL or return to My Events.</div> : <form onSubmit={submit} className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><h2 className="text-lg font-black text-[#101735]">Event information</h2><p className="mt-1 text-sm text-slate-500">Add the details that customers will use to decide whether to attend.</p><div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field name="title" label="Event name" required defaultValue={event?.title} /><Field name="code" label="Unique event code" required defaultValue={event?.code} />
        <label className="text-sm font-semibold text-slate-700">Category<select name="categoryId" required defaultValue={event?.categoryId ?? ""} className={inputClass}><option value="" disabled>Select a category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <Field name="bannerUrl" label="Banner image URL" type="url" defaultValue={event?.bannerUrl} placeholder="https://…" />
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Description<textarea name="description" required maxLength={20000} rows={5} defaultValue={event?.description} className={inputClass} /></label>
      </div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><h2 className="text-lg font-black text-[#101735]">Date and venue</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field name="startsAt" label="Starts" type="datetime-local" required defaultValue={localDateTime(event?.startsAt)} /><Field name="endsAt" label="Ends" type="datetime-local" required defaultValue={localDateTime(event?.endsAt)} />
        <Field name="venueName" label="Venue name" required defaultValue={event?.venue.name} /><Field name="city" label="City" required defaultValue={event?.venue.city} />
        <Field name="address" label="Street address" required defaultValue={event?.venue.address} /><Field name="country" label="Country" required defaultValue={event?.venue.country} />
        <Field name="timezone" label="Time zone" required defaultValue={event?.venue.timezone || "Asia/Kolkata"} />
      </div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><h2 className="text-lg font-black text-[#101735]">Tickets and capacity</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field name="ticketPrice" label="Ticket price (INR)" type="number" min="0" step="0.01" required defaultValue={event?.ticketPrice ?? 0} />
        <Field name="totalSeats" label="Total capacity" type="number" min={event ? event.reservedSeats + event.soldSeats : 1} step="1" required defaultValue={event?.capacity ?? 100} />
      </div><p className="mt-4 rounded-xl bg-violet-50 p-3 text-sm leading-6 text-violet-950">New events are saved as drafts. Only Admin review and approval can make an event available to customers.</p></section>
      <div className="flex flex-wrap justify-end gap-3"><Link to="/organizer/events" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700">Cancel</Link><button type="submit" disabled={saving || categories.length === 0} className="rounded-xl bg-violet-700 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-violet-800 disabled:opacity-50">{saving ? "Saving…" : edit ? "Save draft changes" : "Create event draft"}</button></div>
    </form>}
  </div>;
}

const inputClass = "mt-1.5 block w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100";
function Field({ name, label, defaultValue, type = "text", required = false, min, step, placeholder }: { name: string; label: string; defaultValue?: string | number; type?: string; required?: boolean; min?: number | string; step?: number | string; placeholder?: string }) {
  return <label className="text-sm font-semibold text-slate-700">{label}<input name={name} type={type} defaultValue={defaultValue} required={required} min={min} step={step} placeholder={placeholder} className={inputClass} /></label>;
}
