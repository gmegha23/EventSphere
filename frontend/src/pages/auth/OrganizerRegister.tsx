import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AuthShell } from "../../components/auth/AuthShell";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { organizerFormSchema, type OrganizerFormValues } from "../../services/authSchemas";

export default function OrganizerRegister() {
  const { registerOrganizer } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<OrganizerFormValues>({ resolver: zodResolver(organizerFormSchema) });
  const field = (name: "name" | "organizationName" | "email" | "website", label: string, type = "text", autoComplete?: string) => <div key={name}><label htmlFor={name} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label><input id={name} type={type} autoComplete={autoComplete} {...register(name)} aria-invalid={Boolean(errors[name])} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />{errors[name]?.message && <p role="alert" className="mt-1 text-sm text-rose-700">{errors[name]?.message}</p>}</div>;
  const submit = handleSubmit(async (values) => { setServerError(""); try { await registerOrganizer(values); navigate("/organizer/dashboard"); } catch (error) { setServerError(getErrorMessage(error)); } });
  return <AuthShell title="Host with EventSphere" subtitle="Create your organizer account. Your profile will be reviewed before publishing.">
    <form onSubmit={submit} className="space-y-4" noValidate>
      {field("name", "Full name", "text", "name")}
      {field("organizationName", "Organization name")}
      {field("email", "Work email", "email", "email")}
      {field("website", "Website (optional)", "url")}
      <div><label htmlFor="bio" className="mb-1.5 block text-sm font-semibold text-slate-700">About your organization</label><textarea id="bio" rows={3} {...register("bio")} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />{errors.bio?.message && <p role="alert" className="mt-1 text-sm text-rose-700">{errors.bio.message}</p>}</div>
      <PasswordField label="Password" autoComplete="new-password" {...register("password")} error={errors.password?.message} />
      <PasswordField id="confirmPassword" label="Confirm password" autoComplete="new-password" {...register("confirmPassword")} error={errors.confirmPassword?.message} />
      {serverError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{serverError}</p>}
      <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[#4f46e5] px-4 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Submitting…" : "Submit for review"}</button>
      <p className="text-center text-sm text-slate-600">Already have an account? <Link className="font-bold text-violet-700" to="/login">Sign in</Link></p>
    </form>
  </AuthShell>;
}