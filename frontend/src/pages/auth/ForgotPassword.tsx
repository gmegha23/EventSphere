import { useState } from "react";
import { Link } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "../../components/auth/AuthShell";
import { authService, getErrorMessage } from "../../services/authService";

const schema = z.object({ email: z.string().trim().email("Enter a valid email") });
export default function ForgotPassword() {
  const [message, setMessage] = useState("");
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<{ email: string }>({ resolver: zodResolver(schema) });
  const submit = handleSubmit(async ({ email }) => { setMessage(""); setServerError(""); try { setMessage(await authService.forgotPassword(email)); } catch (error) { setServerError(getErrorMessage(error)); } });
  return <AuthShell title="Reset your password" subtitle="We’ll send a one-time reset link if the account exists.">
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div><label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">Email</label><input id="email" type="email" autoComplete="email" {...register("email")} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />{errors.email && <p role="alert" className="mt-1 text-sm text-rose-700">{errors.email.message}</p>}</div>
      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}{serverError && <p role="alert" className="text-sm text-rose-700">{serverError}</p>}
      <button disabled={isSubmitting} className="w-full rounded-xl bg-[#4f46e5] px-4 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Sending…" : "Send reset link"}</button>
      <p className="text-center text-sm"><Link className="font-semibold text-violet-700" to="/login">Back to sign in</Link></p>
    </form>
  </AuthShell>;
}