import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

const links = [
  { to: "/admin/dashboard", label: "Overview" },
  { to: "/admin/organizers", label: "Organizer requests" },
  { to: "/admin/review", label: "Event requests" },
  { to: "/admin/events", label: "Manage events" },
  { to: "/admin/events/new", label: "Create event" },
  { to: "/admin/customers", label: "Customers" },
  { to: "/admin/bookings", label: "All Bookings" },
  { to: "/admin/reports", label: "Reports & Analytics" },
  { to: "/admin/profile", label: "Profile & Security" },
];

function AdminNavigation({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const location = useLocation();
  return <nav aria-label="Admin navigation" className={mobile ? "grid gap-1 p-3" : "grid gap-1 p-3"}>
    {links.map((link) => {
      const active = link.to === "/admin/events" ? location.pathname.startsWith("/admin/events")
        : link.to === "/admin/customers" ? location.pathname.startsWith("/admin/customers")
          : link.to === "/admin/bookings" ? location.pathname.startsWith("/admin/bookings")
            : link.to === "/admin/reports" ? location.pathname.startsWith("/admin/reports")
              : link.to === "/admin/profile" ? location.pathname.startsWith("/admin/profile")
            : location.pathname === link.to;
      return <Link key={link.to} to={link.to} onClick={onNavigate} aria-current={active ? "page" : undefined} className={`flex items-center rounded-xl px-3.5 py-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${active ? "bg-violet-500/20 text-white shadow-inner" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
        {link.label}
      </Link>;
    })}
    <Link to="/" onClick={onNavigate} className="flex items-center rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white">View public site</Link>
  </nav>;
}

export function AdminShell({ children, title }: { children: ReactNode; title: string }) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  return <div className="min-h-screen bg-[#f5f6fb] text-slate-900">
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101735] text-white shadow-lg shadow-slate-950/10">
      <div className="mx-auto flex h-[4.5rem] max-w-[1600px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/admin/dashboard" className="flex items-center gap-2.5" aria-label="EventSphere Admin home">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 text-sm font-black shadow-md">E</span>
          <span className="text-lg font-black tracking-tight">Event<span className="text-violet-300">Sphere</span><span className="ml-2 hidden text-xs font-semibold tracking-wide text-slate-400 sm:inline">ADMIN</span></span>
        </Link>
        <div className="ml-auto hidden items-center gap-3 sm:flex"><div className="text-right"><p className="text-sm font-bold">{user?.name ?? "Administrator"}</p><p className="text-xs text-slate-400">Admin workspace</p></div><span className="grid h-9 w-9 place-items-center rounded-full border border-violet-300/40 bg-violet-400/15 text-sm font-black text-violet-100">{user?.name?.slice(0, 1).toUpperCase() ?? "A"}</span></div>
        <button type="button" aria-label="Toggle admin navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)} className="ml-auto grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-xl hover:bg-white/10 md:hidden">{mobileOpen ? "×" : "☰"}</button>
      </div>
    </header>
    <div className="mx-auto min-h-[calc(100vh-4.5rem)] max-w-[1600px] md:grid md:grid-cols-[250px_minmax(0,1fr)] lg:grid-cols-[270px_minmax(0,1fr)]">
      <aside className="sticky top-[4.5rem] hidden h-[calc(100vh-4.5rem)] flex-col border-r border-white/5 bg-[#151d3d] md:flex"><div className="border-b border-white/10 px-5 py-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-violet-300">Workspace</p><p className="mt-1 truncate text-sm font-bold text-white">Administration</p></div><AdminNavigation /><div className="mt-auto border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-rose-400/10 hover:text-rose-200"><span aria-hidden="true">↪</span>Log out</button></div></aside>
      <div className="min-w-0">
        {mobileOpen && <div className="absolute left-0 right-0 z-30 border-b border-white/10 bg-[#151d3d] shadow-xl md:hidden"><div className="px-4 py-3 text-sm"><p className="font-bold text-white">{user?.name ?? "Administrator"}</p><p className="text-xs text-slate-400">Admin workspace</p></div><AdminNavigation mobile onNavigate={() => setMobileOpen(false)} /><div className="border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="w-full rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-300 hover:bg-white/10">Log out</button></div></div>}
        <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-9 lg:py-9"><div className="mx-auto max-w-[1380px]"><div className="mb-7"><p className="text-xs font-extrabold uppercase tracking-[.17em] text-violet-700">EventSphere Administration</p><h1 className="mt-2 text-2xl font-black tracking-tight text-[#101735] sm:text-[1.8rem]">{title}</h1></div>{children}</div></main>
      </div>
    </div>
  </div>;
}
