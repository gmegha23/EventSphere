import { useEffect, useState, type FormEvent } from "react";
import OrganizerPageHeader from "../../components/organizer/OrganizerPageHeader";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type OrganizerProfile } from "../../services/workflowService";

export default function OrganizerProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState<OrganizerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    workflowApi.organizerProfile().then((value) => { if (active) setProfile(value); })
      .catch((reason) => { if (active) setError(getErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!profile) return;
    const form = new FormData(event.currentTarget);
    setSaving(true); setError(""); setSuccess("");
    try {
      const updated = await workflowApi.updateOrganizerProfile({
        name: String(form.get("name")).trim(), organizationName: String(form.get("organizationName")).trim(),
        about: String(form.get("about")).trim(), website: String(form.get("website")).trim(),
      });
      setProfile(updated); setEditing(false); setSuccess("Your profile has been saved.");
      await refreshUser();
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-[1100px]">
    <OrganizerPageHeader eyebrow="Account settings" title="Organization profile" description="Manage the details customers and the EventSphere team associate with your organizer account." actions={profile && !editing ? <button type="button" onClick={() => { setEditing(true); setSuccess(""); }} className="rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white hover:bg-violet-800">Edit profile</button> : undefined} />
    {loading && <div role="status" className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />}
    {!loading && error && !profile && <div className="rounded-2xl border border-rose-200 bg-white p-6"><p role="alert" className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && profile && <>
      {success && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{success}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      {profile.status === "REJECTED" && <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-5"><p className="text-xs font-bold uppercase tracking-widest text-rose-800">Admin feedback</p><p className="mt-2 text-sm leading-6 text-rose-900">{profile.rejectionReason || "Your organizer application was rejected. Contact support for next steps."}</p></div>}
      <form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex items-start gap-4"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-violet-50 text-xl font-black text-violet-800">{(profile.organizationName || profile.name).slice(0, 1).toUpperCase()}</span><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Organization details</p><h2 className="mt-1 text-xl font-black text-[#101735]">Profile information</h2><p className="mt-1 text-sm text-slate-500">Keep your organizer details current.</p></div></div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="name" label="Account holder name" defaultValue={profile.name} disabled={!editing} required />
            <Field name="email" label="Account email" defaultValue={profile.email} disabled readOnly />
            <Field name="organizationName" label="Organization name" defaultValue={profile.organizationName} disabled={!editing} required />
            <Field name="website" label="Website" type="url" defaultValue={profile.website} disabled={!editing} placeholder="https://example.com" />
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">About<textarea name="about" defaultValue={profile.about} disabled={!editing} maxLength={5000} rows={5} placeholder="Tell us about your organization" className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3.5 py-3 font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50 disabled:text-slate-600" /></label>
          </div>
          {editing && <div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" disabled={saving} onClick={() => setEditing(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button><button type="submit" disabled={saving} className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50">{saving ? "Saving…" : "Save profile"}</button></div>}
        </section>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Account status</p><span className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold ${profile.status === "APPROVED" ? "bg-emerald-50 text-emerald-800" : profile.status === "REJECTED" ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-800"}`}>{profile.status}</span><dl className="mt-5 space-y-4 text-sm"><div><dt className="text-slate-500">Account role</dt><dd className="mt-1 font-bold text-[#101735]">ORGANIZER</dd></div><div><dt className="text-slate-500">Registered</dt><dd className="mt-1 font-semibold text-[#101735]">{new Date(profile.registeredAt).toLocaleDateString("en-IN")}</dd></div>{profile.approvedAt && <div><dt className="text-slate-500">Approved</dt><dd className="mt-1 font-semibold text-[#101735]">{new Date(profile.approvedAt).toLocaleDateString("en-IN")}</dd></div>}</dl></aside>
      </form>
    </>}
  </div>;
}

function Field({ name, label, defaultValue, disabled = false, readOnly = false, required = false, type = "text", placeholder = "" }: { name: string; label: string; defaultValue: string; disabled?: boolean; readOnly?: boolean; required?: boolean; type?: string; placeholder?: string }) {
  return <label className="text-sm font-semibold text-slate-700">{label}<input name={name} type={type} defaultValue={defaultValue} disabled={disabled} readOnly={readOnly} required={required} placeholder={placeholder} className="mt-1.5 block w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50 disabled:text-slate-600 read-only:bg-slate-50" /></label>;
}
