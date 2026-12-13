import type { ReactNode } from "react";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <main className="min-h-screen bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[1.05fr_.95fr]">
    <aside className="relative hidden overflow-hidden bg-[#101735] px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div className="absolute -right-28 top-16 h-96 w-96 rounded-full bg-violet-600/25 blur-3xl" />
      <div className="relative"><a href="/" className="text-2xl font-black tracking-tight">Event<span className="text-violet-300">Sphere</span></a></div>
      <div className="relative max-w-xl pb-14">
        <p className="mb-5 text-sm font-semibold uppercase tracking-[.24em] text-violet-200">Find your next moment</p>
        <h2 className="text-5xl font-bold leading-[1.08] xl:text-6xl">Every great event starts here.</h2>
        <p className="mt-6 max-w-md text-lg leading-8 text-slate-300">Discover live experiences, gather your people, and make a night worth remembering.</p>
      </div>
      <p className="relative text-sm text-slate-400">A simpler way to be there.</p>
    </aside>
    <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
      <div className="w-full max-w-md">
        <a href="/" className="mb-10 inline-block text-xl font-black tracking-tight text-[#101735] lg:hidden">Event<span className="text-violet-700">Sphere</span></a>
        <header className="mb-8"><h1 className="text-3xl font-bold tracking-tight text-[#101735]">{title}</h1><p className="mt-2 text-slate-600">{subtitle}</p></header>
        {children}
      </div>
    </section>
  </main>;
}