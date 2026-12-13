import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import CustomerHeader from "../../components/customer/CustomerHeader";
import { useAuth } from "../../hooks/useAuth";
import { authService, getErrorMessage, type CustomerProfile } from "../../services/authService";

interface PasswordFields { currentPassword: string; newPassword: string; confirmPassword: string; }
const emptyPassword: PasswordFields = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function CustomerProfilePage() {
  const { refresh } = useAuth();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [password, setPassword] = useState<PasswordFields>(emptyPassword);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const result = await authService.customerProfile();
      setProfile(result); setName(result.name);
    } catch (reason) { setLoadError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadProfile(); }, [loadProfile]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProfileError(""); setProfileSuccess("");
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 120) { setProfileError("Name must be between 2 and 120 characters."); return; }
    setProfileBusy(true);
    try {
      const updated = await authService.updateCustomerProfile(cleanName);
      setProfile(updated); setName(updated.name); setEditing(false); setProfileSuccess("Your profile was updated.");
      try { await refresh(); } catch { /* The profile update already succeeded; the next request can refresh the session. */ }
    } catch (reason) { setProfileError(getErrorMessage(reason)); }
    finally { setProfileBusy(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPasswordError(""); setPasswordSuccess("");
    if (!password.currentPassword) { setPasswordError("Enter your current password."); return; }
    if (password.newPassword.length < 12) { setPasswordError("New password must contain at least 12 characters."); return; }
    if (new TextEncoder().encode(password.newPassword).length > 72) { setPasswordError("New password is too long for bcrypt."); return; }
    if (password.newPassword !== password.confirmPassword) { setPasswordError("New password and confirmation do not match."); return; }
    setPasswordBusy(true);
    try {
      await authService.changeCustomerPassword(password);
      setPassword(emptyPassword);
      setPasswordSuccess("Password changed successfully. Other existing sessions have been signed out.");
      try { await refresh(); } catch { /* The password change succeeded; the renewed browser session can retry. */ }
    } catch (reason) { setPasswordError(getErrorMessage(reason)); }
    finally { setPasswordBusy(false); }
  }

  return <main className="min-h-screen bg-slate-50 text-slate-900"><CustomerHeader />
    <section className="mx-auto max-w-5xl px-5 py-8 sm:py-10 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[.16em] text-violet-700">Account settings</p><h1 className="mt-2 text-3xl font-black tracking-tight text-[#101735] sm:text-4xl">Customer Profile</h1><p className="mt-2 text-slate-600">Manage your personal details and password.</p></div><Link to="/customer/dashboard" className="text-sm font-bold text-violet-800 hover:text-violet-950">Back to Dashboard</Link></div>

      {loading && <div role="status" aria-label="Loading profile" className="mt-7 animate-pulse space-y-4"><div className="h-48 rounded-2xl bg-slate-200"/><div className="h-64 rounded-2xl bg-slate-200"/></div>}
      {!loading && loadError && <div className="mt-7 rounded-2xl border border-rose-200 bg-white p-6 text-center"><h2 className="text-xl font-black text-[#101735]">Profile could not be loaded</h2><p role="alert" className="mt-2 text-rose-700">{loadError}</p><button type="button" onClick={() => void loadProfile()} className="mt-4 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Retry</button></div>}

      {!loading && !loadError && profile && <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="profile-information-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="profile-information-heading" className="text-xl font-black text-[#101735]">Personal information</h2><p className="mt-1 text-sm text-slate-600">Your account identity and contact email.</p></div>{!editing && <button type="button" onClick={() => { setEditing(true); setName(profile.name); setProfileError(""); setProfileSuccess(""); }} className="rounded-lg border border-violet-200 px-4 py-2 text-sm font-bold text-violet-800 hover:bg-violet-50">Edit Profile</button>}</div>
          {profileSuccess && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{profileSuccess}</p>}
          {profileError && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{profileError}</p>}
          {editing ? <form onSubmit={(event) => void saveProfile(event)} className="mt-6 space-y-4">
            <label className="block"><span className="text-sm font-bold text-slate-700">Full name</span><input autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/></label>
            <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Email address</p><p className="mt-1 break-all font-medium text-slate-800">{profile.email}</p><p className="mt-1 text-xs text-slate-500">Email changes are not available here.</p></div>
            <div className="flex flex-wrap gap-3"><button type="submit" disabled={profileBusy} className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{profileBusy ? "Saving…" : "Save Changes"}</button><button type="button" disabled={profileBusy} onClick={() => { setEditing(false); setName(profile.name); setProfileError(""); }} className="rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">Cancel</button></div>
          </form> : <dl className="mt-6 divide-y divide-slate-100"><div className="py-4"><dt className="text-sm text-slate-500">Full name</dt><dd className="mt-1 text-lg font-bold text-slate-900">{profile.name}</dd></div><div className="py-4"><dt className="text-sm text-slate-500">Email address</dt><dd className="mt-1 break-all font-semibold text-slate-800">{profile.email}</dd></div><div className="py-4"><dt className="text-sm text-slate-500">Account role</dt><dd className="mt-1 inline-flex rounded-full bg-violet-50 px-3 py-1 text-sm font-bold text-violet-800">{profile.role}</dd></div><div className="py-4"><dt className="text-sm text-slate-500">Member since</dt><dd className="mt-1 font-semibold text-slate-800">{profile.registeredAt ? new Date(profile.registeredAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : "Registration date unavailable"}</dd></div></dl>}
        </section>

        <section aria-labelledby="change-password-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <h2 id="change-password-heading" className="text-xl font-black text-[#101735]">Change password</h2><p className="mt-1 text-sm text-slate-600">Choose a new password with at least 12 characters.</p>
          {passwordSuccess && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{passwordSuccess}</p>}
          {passwordError && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{passwordError}</p>}
          <form onSubmit={(event) => void changePassword(event)} className="mt-6 space-y-4">
            <label className="block"><span className="text-sm font-bold text-slate-700">Current password</span><input type="password" autoComplete="current-password" required value={password.currentPassword} onChange={(event) => setPassword((value) => ({ ...value, currentPassword: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/></label>
            <label className="block"><span className="text-sm font-bold text-slate-700">New password</span><input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={password.newPassword} onChange={(event) => setPassword((value) => ({ ...value, newPassword: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/></label>
            <label className="block"><span className="text-sm font-bold text-slate-700">Confirm new password</span><input type="password" autoComplete="new-password" required value={password.confirmPassword} onChange={(event) => setPassword((value) => ({ ...value, confirmPassword: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/></label>
            <button type="submit" disabled={passwordBusy} className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{passwordBusy ? "Updating…" : "Update Password"}</button>
          </form>
        </section>
      </div>}
    </section>
  </main>;
}
