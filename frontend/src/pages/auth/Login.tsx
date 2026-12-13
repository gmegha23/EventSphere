import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AuthShell } from "../../components/auth/AuthShell";
import { PasswordField } from "../../components/auth/PasswordField";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { loginFormSchema, type LoginFormValues } from "../../services/authSchemas";
import { authorizedReturnTo, dashboardForRole } from "../../services/navigation";

export default function Login() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginFormValues>({ resolver: zodResolver(loginFormSchema) });
  if (!loading && user) {
    const returnTo = authorizedReturnTo(new URLSearchParams(location.search).get("returnTo"), user.role);
    return <Navigate to={returnTo ?? dashboardForRole[user.role]} replace />;
  }
  const submit = handleSubmit(async (values) => { setServerError(""); try { await login(values); } catch (error) { setServerError(getErrorMessage(error)); } });
  return <AuthShell title="Welcome back" subtitle="Sign in to pick up where your next experience begins.">
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div><label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">Email</label><input id="email" type="email" autoComplete="email" {...register("email")} aria-invalid={Boolean(errors.email)} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />{errors.email && <p role="alert" className="mt-1 text-sm text-rose-700">{errors.email.message}</p>}</div>
      <PasswordField label="Password" autoComplete="current-password" {...register("password")} error={errors.password?.message} />
      <div className="flex justify-end"><Link className="text-sm font-semibold text-violet-700 hover:text-violet-900" to="/forgot-password">Forgot password?</Link></div>
      {serverError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{serverError}</p>}
      <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[#4f46e5] px-4 py-3 font-bold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60">{isSubmitting ? "Signing in…" : "Sign in"}</button>
      <p className="text-center text-sm text-slate-600">New to EventSphere? <Link className="font-bold text-violet-700" to={`/register${location.search}`}>Create an account</Link></p>
      <p className="text-center text-sm text-slate-500"><Link className="font-semibold text-violet-700" to="/organizer/register">Register as an organizer</Link></p>
    </form>
  </AuthShell>;
}
