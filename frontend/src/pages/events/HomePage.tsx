import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EventCard, EventSkeleton } from "../../components/events/EventCard";
import { useAuth } from "../../hooks/useAuth";
import { eventError, eventService, type EventCategory, type EventRecord } from "../../services/eventService";
import type { UserRole } from "../../services/authService";

const dashboardPaths: Record<UserRole, string> = { CUSTOMER: "/customer/dashboard", ORGANIZER: "/organizer/dashboard", ADMIN: "/admin/dashboard" };

export default function HomePage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState({ q: "", city: "", categoryId: "" });
  const [menuOpen, setMenuOpen] = useState(false);

  const loadEvents = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await eventService.list({ limit: 6, sort: "upcoming" });
      setEvents(result.data.slice(0, 6));
    } catch (reason) {
      setError(eventError(reason));
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
    eventService.categories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (search.q.trim()) params.set("q", search.q.trim());
    if (search.city.trim()) params.set("city", search.city.trim());
    if (search.categoryId) params.set("categoryId", search.categoryId);
    navigate(`/events${params.size ? `?${params.toString()}` : ""}`);
  };

  const authActions = user
    ? <><span className="max-w-36 truncate text-sm font-semibold text-slate-600">{user.name}</span><Link to={dashboardPaths[user.role]} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-[#201642] transition hover:border-violet-300 hover:text-violet-800">{user.role === "ADMIN" ? "Admin dashboard" : user.role === "ORGANIZER" ? "Organizer dashboard" : "Customer dashboard"}</Link></>
    : <><Link to="/login" className="rounded-lg px-3 py-2 text-sm font-bold text-slate-700 transition hover:text-violet-800">Sign In</Link><Link to="/register" className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800">Register</Link></>;

  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="relative z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link to="/" aria-label="EventSphere home" className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight text-[#171936]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-700 text-white">E</span>Event<span className="-ml-2 text-violet-700">Sphere</span></Link>
        <div className="hidden items-center gap-5 text-sm font-semibold md:flex"><Link to="/" className="text-violet-800">Home</Link><Link to="/events" className="text-slate-700 transition hover:text-violet-800">Explore Events</Link><Link to="/organizer/register" className="text-slate-700 transition hover:text-violet-800">Become an Organizer</Link></div>
        <div className="hidden items-center gap-2 md:flex">{authActions}</div>
        <button type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 text-xl md:hidden">{menuOpen ? "×" : "☰"}</button>
      </nav>
      {menuOpen && <div className="absolute inset-x-0 top-full border-t border-slate-200 bg-white p-4 shadow-lg md:hidden"><div className="mx-auto flex max-w-7xl flex-col gap-1">{[["Home", "/"], ["Explore Events", "/events"], ["Become an Organizer", "/organizer/register"]].map(([label, to]) => <Link key={to} to={to} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-violet-50">{label}</Link>)}<div className="mt-2 flex flex-wrap items-center gap-2 border-t pt-3">{user ? <><span className="mr-auto text-sm font-semibold">{user.name}</span><Link to={dashboardPaths[user.role]} onClick={() => setMenuOpen(false)} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white">{user.role === "ADMIN" ? "Admin dashboard" : user.role === "ORGANIZER" ? "Organizer dashboard" : "Customer dashboard"}</Link></> : <><Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg border px-4 py-2 text-sm font-bold">Sign In</Link><Link to="/register" onClick={() => setMenuOpen(false)} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white">Register</Link></>}</div></div></div>}
    </header>

    <section className="relative isolate overflow-hidden bg-[#171333] text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_15%_20%,rgba(124,58,237,.45),transparent_40%),linear-gradient(115deg,rgba(18,17,47,.96),rgba(48,24,91,.88),rgba(19,31,65,.94))]" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-20" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1800&q=80')", backgroundPosition: "center 45%", backgroundSize: "cover" }} />
      <div className="mx-auto max-w-7xl px-5 py-14 sm:py-16 lg:px-8 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-violet-200">Your next experience starts here</p>
          <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-6xl">Discover Events.<br/><span className="text-violet-200">Create Memories.</span></h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">Find concerts, workshops, festivals and unforgettable experiences with EventSphere.</p>
        </div>
        <form onSubmit={submitSearch} className="mt-8 grid max-w-5xl gap-2 rounded-2xl bg-white p-2.5 text-slate-800 shadow-xl sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]">
          <label className="rounded-xl px-3 py-2 focus-within:bg-slate-50"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">Event</span><input aria-label="Search event name" value={search.q} onChange={(event) => setSearch({ ...search, q: event.target.value })} placeholder="Name or experience" className="w-full bg-transparent py-1 text-sm outline-none placeholder:text-slate-400" /></label>
          <label className="rounded-xl px-3 py-2 focus-within:bg-slate-50"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">City</span><input aria-label="City or location" value={search.city} onChange={(event) => setSearch({ ...search, city: event.target.value })} placeholder="City or location" className="w-full bg-transparent py-1 text-sm outline-none placeholder:text-slate-400" /></label>
          <label className="rounded-xl px-3 py-2 focus-within:bg-slate-50"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">Category</span><select aria-label="Choose category" value={search.categoryId} onChange={(event) => setSearch({ ...search, categoryId: event.target.value })} className="w-full bg-transparent py-1 text-sm outline-none"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <button className="rounded-xl bg-violet-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-violet-800 sm:col-span-2 lg:col-span-1">Search events</button>
        </form>
        <div className="mt-5 flex flex-wrap gap-3"><Link to="/events" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#201642] transition hover:bg-violet-100">Explore Events <span aria-hidden="true">→</span></Link>{user ? <Link to={dashboardPaths[user.role]} className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10">Go to Dashboard</Link> : <><Link to="/login" className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10">Sign In</Link><Link to="/register" className="rounded-xl border border-white/40 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10">Register</Link></>}</div>
      </div>
    </section>

    <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-700">Find your next plan</p><h2 className="mt-2 text-3xl font-black tracking-tight text-[#171936]">Upcoming Events</h2></div><Link to="/events" className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-800">Explore Events <span aria-hidden="true">→</span></Link></div>
      {error && <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"><span>{error}</span><button type="button" onClick={() => void loadEvents()} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-bold hover:bg-rose-100">Retry</button></div>}
      {loading ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <EventSkeleton key={index} />)}</div> : events.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{events.map((event) => <EventCard key={event.id} event={event} isAuthenticated={authLoading || Boolean(user)} />)}</div> : !error ? <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center"><span aria-hidden="true" className="text-2xl text-violet-700">✦</span><h3 className="mt-2 font-bold text-[#171936]">No upcoming events just yet</h3><p className="mt-1 text-sm text-slate-600">Explore events and check back soon for new experiences.</p><Link to="/events" className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Browse Events</Link></div> : null}
    </section>

    {categories.length > 0 && <section className="border-y border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-5 py-8 lg:px-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-[#171936]">Explore Categories</h2><p className="mt-1 text-sm text-slate-600">Browse published events by interest.</p></div><Link to="/events" className="text-sm font-bold text-violet-700 hover:text-violet-900">All events →</Link></div><div className="mt-4 flex flex-wrap gap-2">{categories.slice(0, 8).map((category) => <Link key={category.id} to={`/events?categoryId=${encodeURIComponent(category.id)}`} className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800">{category.name}</Link>)}</div></div></section>}

    <footer className="bg-[#171333] text-slate-300"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm lg:px-8"><Link to="/" className="font-black text-white">EventSphere</Link><div className="flex flex-wrap gap-x-5 gap-y-2"><Link className="hover:text-white" to="/events">Explore Events</Link><Link className="hover:text-white" to="/organizer/register">Become an Organizer</Link><Link className="hover:text-white" to="/login">Sign In</Link></div><span className="text-xs text-slate-400">© {new Date().getFullYear()} EventSphere</span></div></footer>
  </main>;
}
