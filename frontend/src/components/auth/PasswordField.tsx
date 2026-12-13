import { useState, type InputHTMLAttributes } from "react";

export function PasswordField({ label = "Password", error, id = "password", ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  const [visible, setVisible] = useState(false);
  return <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
    <div className="relative">
      <input {...props} id={id} type={visible ? "text" : "password"} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 pr-20 outline-none transition focus:border-violet-600 focus:ring-4 focus:ring-violet-100" />
      <button type="button" onClick={() => setVisible((value) => !value)} className="absolute inset-y-0 right-3 text-sm font-semibold text-violet-700" aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>
    </div>
    {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-rose-700">{error}</p>}
  </div>;
}