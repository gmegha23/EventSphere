import { useEffect, useState, type FormEvent } from "react";
import { AdminShell } from "../../components/admin/AdminShell";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../hooks/useAuth";
import { changePasswordFormSchema, type ChangePasswordFormValues } from "../../services/authSchemas";
import { authService, getErrorMessage, type AdminProfile } from "../../services/authService";

const emptyPassword: ChangePasswordFormValues = { currentPassword: "", newPassword: "", confirmPassword: "" };
const inputClass = "mt-1.5 block w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-normal outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50 disabled:text-slate-600";

export default function AdminProfilePage() {
  const { refreshUser, acceptSession } = useAuth();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [password, setPassword] = useState<ChangePasswordFormValues>(emptyPassword);
  const [passwordIssues, setPasswordIssues] = useState<Record<string, string>>({});
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true); setProfileError("");
    authService.adminProfile().then((value) => { if (active) { setProfile(value); setName(value.name); } })
      .catch((reason) => { if (active) setProfileError(getErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProfileError(""); setProfileSuccess("");
    if (name.trim().length < 2 || name.trim().length > 120) { setProfileError("Name must contain 2 to 120 characters."); return; }
    setSavingProfile(true);
    try {
      const updated = await authService.updateAdminProfile(name.trim());
      setProfile(updated); setName(updated.name); setEditing(false); setProfileSuccess("Profile updated successfully.");
      try { await refreshUser(); } catch { /* The profile write succeeded; session refresh can happen on the next request. */ }
    } catch (reason) { setProfileError(getErrorMessage(reason)); }
    finally { setSavingProfile(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPasswordError(""); setPasswordSuccess("");
    const parsed = changePasswordFormSchema.safeParse(password);
    if (!parsed.success) {
      const issues: Record<string, string> = {};
      for (const issue of parsed.error.issues) if (issue.path[0]) issues[String(issue.path[0])] = issue.message;
      setPasswordIssues(issues); return;
    }
    setPasswordIssues({}); setSavingPassword(true);
    try {
      const session = await authService.changeAdminPassword(parsed.data);
      acceptSession(session); setPassword(emptyPassword);
      setPasswordSuccess("Password changed successfully. Other existing sessions have been signed out.");
    } catch (reason) { setPasswordError(getErrorMessage(reason)); }
    finally { setSavingPassword(false); }
  }

  return <AdminShell title="Profile & Security">
    <div className="mb-6"><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Account settings</p><h2 className="mt-1 text-lg font-black text-[#101735]">Manage your administrator account</h2><p className="mt-1 text-sm text-slate-500">Update your name and protect your sign-in credentials.</p></div>
    {loading && <div role="status" aria-label="Loading admin profile" className="grid gap-5 lg:grid-cols-2"><div className="h-72 animate-pulse rounded-2xl border bg-white"/><div className="h-72 animate-pulse rounded-2xl border bg-white"/></div>}
    {!loading && profileError && !profile && <div className="rounded-2xl border border-rose-200 bg-white p-6"><p role="alert" className="text-sm text-rose-800">{profileError}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && profile && <>
      {profileSuccess && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{profileSuccess}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section aria-labelledby="admin-profile-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-4"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-violet-50 text-xl font-black text-violet-800">{profile.name.slice(0, 1).toUpperCase()}</span><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Administrator</p><h2 id="admin-profile-heading" className="mt-1 text-xl font-black text-[#101735]">Profile information</h2></div></div>{!editing && <button type="button" onClick={() => { setEditing(true); setProfileError(""); setProfileSuccess(""); }} className="rounded-xl border border-violet-200 px-4 py-2 text-sm font-bold text-violet-800 hover:bg-violet-50">Edit profile</button>}</div>
          {profileError && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{profileError}</p>}
          <form onSubmit={(event) => void saveProfile(event)} className="space-y-4">
            <label className="block text-sm font-semibold text-slate-700">Full name<input aria-label="Admin full name" value={name} onChange={(event) => setName(event.target.value)} disabled={!editing || savingProfile} maxLength={120} required className={inputClass}/></label>
            <label className="block text-sm font-semibold text-slate-700">Email address<input aria-label="Admin email" value={profile.email} readOnly disabled className={inputClass}/><span className="mt-1 block text-xs font-normal text-slate-500">Email changes are not available in profile settings.</span></label>
            <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Account role</p><p className="mt-1 font-bold text-[#101735]">{profile.role}</p><p className="mt-1 text-xs text-slate-500">Role changes are restricted to account provisioning.</p></div><div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Account created</p><p className="mt-1 font-semibold text-[#101735]">{profile.registeredAt ? new Date(profile.registeredAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : "Date unavailable"}</p></div></div>
            {editing && <div className="flex flex-wrap justify-end gap-3 pt-2"><button type="button" disabled={savingProfile} onClick={() => { setName(profile.name); setEditing(false); setProfileError(""); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button><button type="submit" disabled={savingProfile} className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50">{savingProfile ? "Saving…" : "Save profile"}</button></div>}
          </form>
        </section>
        <section aria-labelledby="admin-security-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6"><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Sign-in protection</p><h2 id="admin-security-heading" className="mt-1 text-xl font-black text-[#101735]">Password & security</h2><p className="mt-1 text-sm text-slate-500">Changing your password signs out other active sessions.</p></div>
          {passwordSuccess && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{passwordSuccess}</p>}
          {passwordError && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{passwordError}</p>}
          <form onSubmit={(event) => void changePassword(event)} className="space-y-4">
            <PasswordField id="admin-current-password" label="Current password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword((value) => ({ ...value, currentPassword: event.target.value }))} error={passwordIssues.currentPassword}/>
            <PasswordField id="admin-new-password" label="New password" autoComplete="new-password" minLength={12} maxLength={72} value={password.newPassword} onChange={(event) => setPassword((value) => ({ ...value, newPassword: event.target.value }))} error={passwordIssues.newPassword}/>
            <PasswordField id="admin-confirm-password" label="Confirm new password" autoComplete="new-password" value={password.confirmPassword} onChange={(event) => setPassword((value) => ({ ...value, confirmPassword: event.target.value }))} error={passwordIssues.confirmPassword}/>
            <p className="text-xs text-slate-500">Use at least 12 characters. Passwords longer than bcrypt’s 72-byte limit are rejected.</p>
            <button type="submit" disabled={savingPassword} className="rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50">{savingPassword ? "Updating password…" : "Update password"}</button>
          </form>
        </section>
      </div>
    </>}
  </AdminShell>;
}
