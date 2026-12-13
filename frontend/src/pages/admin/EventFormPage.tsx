import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { eventError, eventService, type EventCategory, type EventInput, type EventRecord } from "../../services/eventService";

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function EventFormPage() {
  const { id } = useParams();
  const edit = Boolean(id);
  const navigate = useNavigate();
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(edit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    eventService.categories().then(setCategories).catch((reason) => setError(eventError(reason)));
    if (id) eventService.get(id, true).then(setEvent).catch((reason) => setError(eventError(reason))).finally(() => setLoading(false));
  }, [id]);

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault(); setSaving(true); setError("");
    const form = new FormData(formEvent.currentTarget);
    const startsAt = new Date(String(form.get("startsAt"))).toISOString();
    const endsAt = new Date(String(form.get("endsAt"))).toISOString();
    const input: EventInput = {
      code: String(form.get("code")), title: String(form.get("title")), description: String(form.get("description")),
      bannerUrl: String(form.get("bannerUrl") ?? ""), categoryId: String(form.get("categoryId")),
      venue: { name: String(form.get("venueName")), address: String(form.get("address")), city: String(form.get("city")), country: String(form.get("country")), timezone: String(form.get("timezone") || "Asia/Kolkata") },
      startsAt, endsAt, ticketPrice: Number(form.get("ticketPrice")), totalSeats: Number(form.get("totalSeats")),
      status: edit ? "DRAFT" : String(form.get("status")), featured: form.get("featured") === "on",
    };
    try {
      const { status: _status, ...editable } = input;
      const saved = edit && id ? await eventService.update(id, editable) : await eventService.create(input);
      navigate("/admin/events/" + saved.id, { replace: true });
    } catch (reason) { setError(eventError(reason)); }
    finally { setSaving(false); }
  };

  if (loading) return <AdminShell title={edit ? "Edit event" : "Create event"}><div className="h-96 animate-pulse rounded-2xl bg-white" /></AdminShell>;
  return <AdminShell title={edit ? "Edit event" : "Create event"}>
    {error && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
    <form onSubmit={submit} className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-lg font-bold text-[#101735]">Event information</h2><p className="mt-1 text-sm text-slate-500">Share the event details customers will see.</p><div className="mt-5 grid gap-5 md:grid-cols-2">
        <Field name="title" label="Event name" required defaultValue={event?.title} />
        <Field name="code" label="Unique event code" required defaultValue={event?.code} placeholder="EVT-LIVE-2027" />
        <label className="text-sm font-semibold">Category<select name="categoryId" required defaultValue={event?.categoryId ?? ""} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5"><option value="" disabled>Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <Field name="bannerUrl" label="Event banner image URL" type="url" defaultValue={event?.bannerUrl} placeholder="https://..." />
        <label className="text-sm font-semibold md:col-span-2">Description<textarea name="description" required minLength={1} maxLength={20000} defaultValue={event?.description} rows={5} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
      </div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-lg font-bold text-[#101735]">Date and venue</h2><div className="mt-5 grid gap-5 md:grid-cols-2">
        <Field name="startsAt" label="Starts" type="datetime-local" required defaultValue={event ? localDateTime(event.startsAt) : ""} />
        <Field name="endsAt" label="Ends" type="datetime-local" required defaultValue={event ? localDateTime(event.endsAt) : ""} />
        <Field name="venueName" label="Venue" required defaultValue={event?.venue.name} />
        <Field name="city" label="City" required defaultValue={event?.venue.city} />
        <Field name="address" label="Address" required defaultValue={event?.venue.address} />
        <Field name="country" label="Country" required defaultValue={event?.venue.country} />
        <Field name="timezone" label="Time zone" required defaultValue={event?.venue.timezone ?? "Asia/Kolkata"} />
      </div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h2 className="text-lg font-bold text-[#101735]">Ticket inventory and visibility</h2><div className="mt-5 grid gap-5 md:grid-cols-3">
        <Field name="ticketPrice" label="Ticket price (₹)" type="number" min="0" step="0.01" required defaultValue={event?.ticketPrice ?? 0} />
        <Field name="totalSeats" label="Total seats" type="number" min={event ? event.reservedSeats + event.soldSeats : 1} step="1" required defaultValue={event?.capacity ?? 100} />
        {!edit && <label className="text-sm font-semibold">Initial status<select name="status" defaultValue="DRAFT" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5"><option value="DRAFT">Draft</option><option value="APPROVED">Approved and publish</option></select></label>}
        {edit && <div className="text-sm"><span className="font-semibold">Approval:</span> {event?.approvalStatus ?? event?.status} · <span className="font-semibold">Publishing:</span> {event?.publicationStatus ?? "UNPUBLISHED"}. Use the publish action in Manage Events to change visibility.</div>}
        <label className="flex items-center gap-3 text-sm font-semibold md:col-span-3"><input name="featured" type="checkbox" defaultChecked={event?.featured ?? false} className="h-4 w-4 accent-violet-700" /> Feature this event on the home page</label>
      </div>{edit && event && <p className="mt-4 text-sm text-slate-500">Reserved and sold capacity: {event.reservedSeats + event.soldSeats}. Capacity cannot be reduced below this amount.</p>}</section>
      <div className="flex flex-wrap justify-end gap-3"><Link to="/admin/events" className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700">Cancel</Link><button disabled={saving || categories.length === 0} className="rounded-xl bg-violet-700 px-6 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-50">{saving ? "Saving..." : edit ? "Save changes" : "Create event"}</button></div>
    </form>
  </AdminShell>;
}

function Field({ name, label, type = "text", defaultValue, required = false, ...props }: { name: string; label: string; type?: string; defaultValue?: string | number; required?: boolean; placeholder?: string; min?: string | number; max?: string | number; step?: string | number }) {
  return <label className="text-sm font-semibold">{label}<input name={name} type={type} defaultValue={defaultValue} required={required} {...props} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100" /></label>;
}
