import { createContext, useContext, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

const CustomerLayoutContext = createContext(false);
export const useInsideCustomerLayout = () => useContext(CustomerLayoutContext);

const links = [
  { label: "Overview", to: "/customer/dashboard", icon: "overview" },
  { label: "Explore Events", to: "/events", icon: "events" },
  { label: "My Bookings", to: "/customer/bookings", icon: "bookings" },
  { label: "My Profile", to: "/customer/profile", icon: "profile" },
];
const icons: Record<string, string> = {
  overview: "M3 3h7v7H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 14h7v7H3z",
  events: "M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16",
  bookings: "M5 4h14v17H5z M8 8h8 M8 12h8 M8 16h5",
  profile: "M20 21a8 8 0 0 0-16 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
};

function Icon({ name }: { name: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0"><path d={icons[name]} /></svg>;
}

function Navigation({ close }: { close?: () => void }) {
  const { pathname } = useLocation();
  return <nav aria-label="Customer navigation" className="grid gap-1 p-3">
    {links.map(({ label, to, icon }) => {
      const active = to === "/events" ? pathname === "/events" || /^\/events\/[^/]+/.test(pathname) : to === "/customer/bookings" ? pathname === to || pathname.startsWith(`${to}/`) : pathname === to;
      return <NavLink key={to} to={to} onClick={close} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${active ? "bg-violet-500/20 text-white shadow-inner" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}><Icon name={icon} />{label}</NavLink>;
    })}
  </nav>;
}

export default function CustomerLayout({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const content = children ?? <Outlet />;
  return <CustomerLayoutContext.Provider value>
    <div className="min-h-screen bg-[#f5f6fb] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101735] text-white shadow-lg shadow-slate-950/10">
        <div className="mx-auto flex h-[4.5rem] max-w-[1600px] items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/customer/dashboard" aria-label="EventSphere customer home" className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 text-sm font-black shadow-md">E</span><span className="text-lg font-black tracking-tight">Event<span className="text-violet-300">Sphere</span><span className="ml-2 hidden text-xs font-semibold tracking-wide text-slate-400 sm:inline">CUSTOMER</span></span></Link>
          <div className="ml-auto hidden min-w-0 items-center gap-3 sm:flex"><div className="max-w-56 text-right"><p className="truncate text-sm font-bold">{user?.name}</p><p className="truncate text-xs text-slate-400">Customer account</p></div><span className="grid h-9 w-9 place-items-center rounded-full border border-violet-300/40 bg-violet-400/15 text-sm font-black text-violet-100">{user?.name?.slice(0, 1).toUpperCase() ?? "C"}</span></div>
          <button type="button" aria-label="Toggle customer navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)} className="ml-auto grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-xl hover:bg-white/10 md:hidden">{mobileOpen ? "×" : "☰"}</button>
        </div>
      </header>
      <div className="mx-auto min-h-[calc(100vh-4.5rem)] max-w-[1600px] md:grid md:grid-cols-[250px_minmax(0,1fr)] lg:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="sticky top-[4.5rem] hidden h-[calc(100vh-4.5rem)] flex-col border-r border-white/5 bg-[#151d3d] md:flex"><div className="border-b border-white/10 px-5 py-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-violet-300">Workspace</p><p className="mt-1 truncate text-sm font-bold text-white">Your EventSphere</p></div><Navigation /><div className="mt-auto border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-rose-400/10 hover:text-rose-200"><span aria-hidden="true">↪</span>Log out</button></div></aside>
        <div className="min-w-0">{mobileOpen && <div className="absolute left-0 right-0 z-30 border-b border-white/10 bg-[#151d3d] shadow-xl md:hidden"><div className="px-4 py-3 text-sm"><p className="font-bold text-white">{user?.name}</p><p className="text-xs text-slate-400">Customer account</p></div><Navigation close={() => setMobileOpen(false)} /><div className="border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="w-full rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-300 hover:bg-white/10">Log out</button></div></div>}<div className="min-w-0">{content}</div></div>
      </div>
    </div>
  </CustomerLayoutContext.Provider>;
}
