import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AuthShell } from "../../components/auth/AuthShell";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { registrationFormSchema, type RegistrationFormValues } from "../../services/authSchemas";
import { authorizedReturnTo, dashboardForRole } from "../../services/navigation";

function Field({ label, error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return <div><label htmlFor={props.name} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label><input {...props} id={props.name} aria-invalid={Boolean(error)} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />{error && <p role="alert" className="mt-1 text-sm text-rose-700">{error}</p>}</div>;
}
export default function Register() {
  const { user, loading, register: registerUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegistrationFormValues>({ resolver: zodResolver(registrationFormSchema) });
  if (!loading && user) return <Navigate to={authorizedReturnTo(new URLSearchParams(location.search).get("returnTo"), user.role) ?? dashboardForRole[user.role]} replace />;
  const submit = handleSubmit(async (values) => { setServerError(""); try { await registerUser(values); navigate(authorizedReturnTo(new URLSearchParams(location.search).get("returnTo"), "CUSTOMER") ?? dashboardForRole.CUSTOMER); } catch (error) { setServerError(getErrorMessage(error)); } });
  return <AuthShell title="Create your account" subtitle="One account for the experiences you love.">
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Full name" autoComplete="name" {...register("name")} error={errors.name?.message} />
      <Field label="Email" type="email" autoComplete="email" {...register("email")} error={errors.email?.message} />
      <PasswordField label="Password" autoComplete="new-password" {...register("password")} error={errors.password?.message} />
      <PasswordField id="confirmPassword" label="Confirm password" autoComplete="new-password" {...register("confirmPassword")} error={errors.confirmPassword?.message} />
      {serverError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{serverError}</p>}
      <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[#4f46e5] px-4 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Creating account…" : "Create account"}</button>
      <p className="text-center text-sm text-slate-600">Already registered? <Link className="font-bold text-violet-700" to={`/login${location.search}`}>Sign in</Link></p>
    </form>
  </AuthShell>;
}
