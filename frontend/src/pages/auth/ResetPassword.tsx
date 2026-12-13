import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AuthShell } from "../../components/auth/AuthShell";
import { PasswordField } from "../../components/auth/PasswordField";
import { authService, getErrorMessage } from "../../services/authService";
import { resetFormSchema, type ResetFormValues } from "../../services/authSchemas";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [message, setMessage] = useState("");
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ResetFormValues>({ resolver: zodResolver(resetFormSchema) });
  const submit = handleSubmit(async ({ password, confirmPassword }) => { setMessage(""); setServerError(""); try { setMessage(await authService.resetPassword(token, password, confirmPassword)); } catch (error) { setServerError(getErrorMessage(error)); } });
  return <AuthShell title="Choose a new password" subtitle="Use a strong password you have not used before.">
    {!token && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">This reset link is missing its token.</p>}
    <form onSubmit={submit} className="space-y-5" noValidate>
      <PasswordField label="New password" autoComplete="new-password" {...register("password")} error={errors.password?.message} />
      <PasswordField id="confirmPassword" label="Confirm new password" autoComplete="new-password" {...register("confirmPassword")} error={errors.confirmPassword?.message} />
      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}{serverError && <p role="alert" className="text-sm text-rose-700">{serverError}</p>}
      <button disabled={isSubmitting || !token} className="w-full rounded-xl bg-[#4f46e5] px-4 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{isSubmitting ? "Updating…" : "Update password"}</button>
      {message && <p className="text-center text-sm"><Link className="font-semibold text-violet-700" to="/login">Sign in</Link></p>}
    </form>
  </AuthShell>;
}