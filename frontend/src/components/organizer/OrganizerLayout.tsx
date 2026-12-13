import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../services/authService";
import { workflowApi } from "../../services/workflowService";

const routes = [
  { label: "Overview", to: "/organizer/dashboard", icon: "overview" },
  { label: "My Events", to: "/organizer/events", icon: "events", approved: true },
  { label: "Create Event", to: "/organizer/events/new", icon: "create", approved: true },
  { label: "Bookings", to: "/organizer/bookings", icon: "bookings", approved: true },
  { label: "Scan Tickets", to: "/organizer/tickets", icon: "scan", approved: true },
  { label: "Event Performance", to: "/organizer/performance", icon: "performance", approved: true },
  { label: "Submission Status", to: "/organizer/submissions", icon: "submissions" },
  { label: "Profile", to: "/organizer/profile", icon: "profile" },
];

const iconPaths: Record<string, string> = {
  overview: "M3 3h7v7H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 14h7v7H3z",
  events: "M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16",
  create: "M12 5v14 M5 12h14",
  bookings: "M5 4h14v17H5z M8 8h8 M8 12h8 M8 16h5",
  scan: "M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M8 12h8 M12 8v8",
  performance: "M4 19V5 M4 19h17 M8 15l4-5 3 3 5-7",
  submissions: "M5 4h14v17H5z M8 9h8 M8 13h8 M8 17h5",
  profile: "M20 21a8 8 0 0 0-16 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
};

function NavIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0"><path d={iconPaths[name]} /></svg>;
}

function OrganizerLinks({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const { user } = useAuth();
  const location = useLocation();
  const approved = user?.organizerStatus === "APPROVED";
  const links = routes.filter((route) => !route.approved || approved);
  return <nav aria-label="Organizer navigation" className={mobile ? "grid gap-1 p-3" : "grid gap-1 p-3"}>
    {links.map((route) => {
      const active = route.to === "/organizer/events"
        ? location.pathname.startsWith("/organizer/events")
        : route.to === "/organizer/bookings"
          ? location.pathname === route.to || /^\/organizer\/events\/[^/]+\/bookings$/.test(location.pathname)
          : location.pathname === route.to;
      return <NavLink key={route.to} to={route.to} onClick={onNavigate} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${active ? "bg-violet-500/20 text-white shadow-inner" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
        <NavIcon name={route.icon} />{route.label}{route.label === "Submission Status" && user?.organizerStatus === "PENDING" && <span className="ml-auto rounded-full bg-amber-300/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">PENDING</span>}
      </NavLink>;
    })}
  </nav>;
}

export default function OrganizerLayout() {
  const { user, logout } = useAuth();
  const [profile, setProfile] = useState<{ organizationName: string } | null>(null);
  const [profileError, setProfileError] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    workflowApi.organizerProfile().then((value) => { if (active) setProfile(value); }).catch((reason) => { if (active) setProfileError(getErrorMessage(reason)); });
    return () => { active = false; };
  }, []);

  return <div className="min-h-screen bg-[#f5f6fb] text-slate-900">
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101735] text-white shadow-lg shadow-slate-950/10">
      <div className="mx-auto flex h-[4.5rem] max-w-[1600px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/organizer/dashboard" className="flex items-center gap-2.5" aria-label="EventSphere Organizer home">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 text-sm font-black shadow-md">E</span>
          <span className="text-lg font-black tracking-tight">Event<span className="text-violet-300">Sphere</span><span className="ml-2 hidden text-xs font-semibold tracking-wide text-slate-400 sm:inline">ORGANIZER</span></span>
        </Link>
        <div className="ml-auto hidden min-w-0 items-center gap-3 sm:flex">
          <div className="max-w-56 text-right"><p className="truncate text-sm font-bold">{user?.name}</p><p className="truncate text-xs text-slate-400">{profile?.organizationName ?? (profileError ? "Organization profile unavailable" : "Loading organization…")}</p></div>
          <span className="grid h-9 w-9 place-items-center rounded-full border border-violet-300/40 bg-violet-400/15 text-sm font-black text-violet-100">{user?.name?.slice(0, 1).toUpperCase() ?? "O"}</span>
        </div>
        <button type="button" aria-label="Toggle organizer navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)} className="ml-auto grid h-10 w-10 place-items-center rounded-xl border border-white/15 text-xl hover:bg-white/10 md:hidden">{mobileOpen ? "×" : "☰"}</button>
      </div>
    </header>

    <div className="mx-auto min-h-[calc(100vh-4.5rem)] max-w-[1600px] md:grid md:grid-cols-[250px_minmax(0,1fr)] lg:grid-cols-[270px_minmax(0,1fr)]">
      <aside className="sticky top-[4.5rem] hidden h-[calc(100vh-4.5rem)] flex-col border-r border-white/5 bg-[#151d3d] md:flex">
        <div className="border-b border-white/10 px-5 py-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-violet-300">Workspace</p><p className="mt-1 truncate text-sm font-bold text-white">{profile?.organizationName ?? "Organizer account"}</p></div>
        <OrganizerLinks />
        <div className="mt-auto border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-rose-400/10 hover:text-rose-200"><span aria-hidden="true">↪</span>Log out</button></div>
      </aside>

      <div className="min-w-0">
        {mobileOpen && <div className="absolute left-0 right-0 z-30 border-b border-white/10 bg-[#151d3d] shadow-xl md:hidden"><div className="px-4 py-3 text-sm"><p className="font-bold text-white">{user?.name}</p><p className="text-xs text-slate-400">{profile?.organizationName ?? "Organizer account"}</p></div><OrganizerLinks mobile onNavigate={() => setMobileOpen(false)} /><div className="border-t border-white/10 p-3"><button type="button" onClick={() => void logout()} className="w-full rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-300 hover:bg-white/10">Log out</button></div></div>}
        <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-9 lg:py-9"><Outlet /></main>
      </div>
    </div>
  </div>;
}
