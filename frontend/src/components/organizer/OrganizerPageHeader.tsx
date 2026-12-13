import type { ReactNode } from "react";

export default function OrganizerPageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0"><p className="text-xs font-extrabold uppercase tracking-[.17em] text-violet-700">{eyebrow}</p><h1 className="mt-2 text-2xl font-black tracking-tight text-[#101735] sm:text-[1.8rem]">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>}</div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>;
}
