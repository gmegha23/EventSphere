import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EventCard, EventSkeleton } from "../../components/events/EventCard";
import { useAuth } from "../../hooks/useAuth";
import { eventError, eventService, type EventCategory, type EventRecord } from "../../services/eventService";
import type { UserRole } from "../../services/authService";
import CustomerHeader from "../../components/customer/CustomerHeader";

type EventFilters = { q: string; categoryId: string; category: string };
const emptyFilters: EventFilters = { q: "", categoryId: "", category: "" };
const dashboardPaths: Record<UserRole, string> = { CUSTOMER: "/customer/dashboard", ORGANIZER: "/organizer/dashboard", ADMIN: "/admin/dashboard" };

function readFilters(params: URLSearchParams): EventFilters {
  return { q: params.get("q") ?? "", categoryId: params.get("categoryId") ?? "", category: params.get("category") ?? "" };
}

function toSearchParams(filters: EventFilters) {
  const params = new URLSearchParams();
  for (const key of ["q", "categoryId", "category"] as const) {
    const value = filters[key].trim();
    if (value) params.set(key, value);
  }
  return params;
}

export default function ExploreEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, loading: authLoading } = useAuth();
  const [filters, setFilters] = useState<EventFilters>(() => readFilters(searchParams));
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [categoriesError, setCategoriesError] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);

  const loadEvents = async (activeFilters: EventFilters, currentPage = 1) => {
    setEventsLoading(true);
    setEventsError("");
    try {
      // Public list/search endpoints apply the backend's approved, published, upcoming filters.
      const result = await eventService.list({
        q: activeFilters.q.trim() || undefined,
        categoryId: activeFilters.categoryId || undefined,
        category: activeFilters.category || undefined,
        page: currentPage,
        limit: 9,
      });
      setEvents(result.data);
      setTotal(result.pagination.total);
      setPages(result.pagination.pages);
    } catch (reason) {
      setEventsError(eventError(reason));
      setEvents([]);
      setTotal(0);
      setPages(0);
    } finally {
      setEventsLoading(false);
    }
  };

  const loadCategories = async () => {
    setCategoriesLoading(true);
    setCategoriesError("");
    try {
      setCategories(await eventService.categories());
    } catch (reason) {
      setCategories([]);
      setCategoriesError(eventError(reason));
    } finally {
      setCategoriesLoading(false);
    }
  };

  useEffect(() => {
    void loadCategories();
    void loadEvents(readFilters(searchParams), 1);
    // Read initial homepage/search URL filters once; later changes go through Search/Clear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (nextFilters: EventFilters) => {
    setFilters(nextFilters);
    setPage(1);
    setSearchParams(toSearchParams(nextFilters));
    void loadEvents(nextFilters, 1);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(filters);
  };
  const clear = () => apply({ ...emptyFilters });
  const setField = (key: keyof EventFilters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const active = [
    filters.q && `Search: ${filters.q}`,
    filters.categoryId && `Category: ${categories.find((category) => category.id === filters.categoryId)?.name ?? filters.categoryId}`,
    filters.category && `Category: ${filters.category}`,
  ].filter(Boolean);

  return <main className="min-h-screen bg-slate-50 text-slate-900">
    {user?.role === "CUSTOMER" ? <CustomerHeader /> : <header className="border-b border-white/10 bg-[#101735] text-white">
      <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link to="/" aria-label="EventSphere home" className="flex items-center gap-2 text-xl font-black tracking-tight text-white"><span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-700 text-white">E</span>Event<span className="-ml-2 text-violet-300">Sphere</span></Link>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold"><Link to="/" className="text-slate-200 hover:text-white">Home</Link><Link to="/events" aria-current="page" className="text-violet-200">Explore Events</Link><Link to="/organizer/register" className="text-slate-200 hover:text-white">Become an Organizer</Link></div>
        {user ? <details className="relative"><summary className="cursor-pointer list-none rounded-xl border border-white/20 px-4 py-2 text-sm font-bold">{user.name}</summary><div className="absolute right-0 z-20 mt-2 min-w-48 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl"><Link to={dashboardPaths[user.role]} className="block rounded-lg px-3 py-2 text-sm font-semibold">{user.role === "ADMIN" ? "Admin dashboard" : user.role === "ORGANIZER" ? "Organizer dashboard" : "Customer dashboard"}</Link>{user.role === "ORGANIZER" && <Link to="/organizer/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Organizer profile</Link>}<button type="button" onClick={() => void logout()} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Sign out</button></div></details> : <div className="flex items-center gap-2"><Link to="/login" className="rounded-lg px-3 py-2 text-sm font-bold text-slate-100 hover:text-white">Sign In</Link><Link to="/register" className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Register</Link></div>}
      </nav>
    </header>}

    <section className="bg-gradient-to-br from-[#171333] via-[#32195b] to-[#14223f] text-white">
      <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-violet-200">The city is yours to explore</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">Find Your Next Experience</h1>
        <p className="mt-2 text-sm text-slate-200">Discover concerts, festivals, workshops, conferences and more.</p>
        <form onSubmit={submit} className="mt-5 grid max-w-4xl gap-2 rounded-2xl bg-white p-2 text-slate-900 sm:grid-cols-[1.5fr_1fr_auto_auto]">
          <label className="rounded-xl px-3 py-2 focus-within:bg-slate-50"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">Event name</span><input aria-label="Search event name" value={filters.q} onChange={(event) => setField("q", event.target.value)} placeholder="Search events" className="w-full bg-transparent py-1 text-sm outline-none" /></label>
          <label className="rounded-xl px-3 py-2 focus-within:bg-slate-50"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">Category</span><select aria-label="Filter by category" value={filters.categoryId || filters.category} onChange={(event) => setFilters((current) => ({ ...current, categoryId: event.target.value, category: "" }))} className="w-full bg-transparent py-1 text-sm outline-none"><option value="">All Categories</option>{filters.category && <option value={filters.category}>{filters.category}</option>}{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <button type="submit" className="rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white hover:bg-violet-800">Search</button>
          <button type="button" onClick={clear} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">Clear filters</button>
        </form>
        {categoriesLoading ? <p role="status" className="mt-2 text-xs text-violet-100">Loading categories…</p> : categoriesError ? <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 text-xs text-rose-100"><span>{categoriesError}</span><button type="button" onClick={() => void loadCategories()} className="font-bold underline">Retry categories</button></div> : categories.length === 0 ? <p className="mt-2 text-xs text-violet-100">No categories are available right now.</p> : null}
      </div>
    </section>

    <section aria-labelledby="results-heading" className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-violet-700">Make a plan</p><h2 id="results-heading" className="mt-1 text-2xl font-black text-[#171936] sm:text-3xl">Explore Events</h2><p aria-live="polite" className="mt-1 text-sm text-slate-600">{eventsLoading ? "Finding events…" : eventsError ? "Results unavailable" : `${total} ${total === 1 ? "event" : "events"} available`}</p></div>{active.length > 0 && <p className="text-sm text-slate-600">{active.join(" · ")}</p>}</div>
      {eventsError && <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"><span>{eventsError}</span><button type="button" onClick={() => void loadEvents(filters, page)} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-bold hover:bg-rose-100">Retry</button></div>}
      {eventsLoading ? <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <EventSkeleton key={index} />)}</div> : events.length > 0 ? <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{events.map((event) => <EventCard key={event.id} event={event} isAuthenticated={authLoading || Boolean(user)} />)}</div> : !eventsError && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-9 text-center"><span aria-hidden="true" className="text-2xl text-violet-700">✦</span><h3 className="mt-2 text-lg font-bold">No events found</h3><p className="mt-1 text-sm text-slate-600">Try another event name or category, or check back later.</p>{active.length > 0 && <button type="button" onClick={clear} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Clear filters</button>}</div>}
      {!eventsLoading && !eventsError && pages > 1 && <div className="mt-8 flex items-center justify-center gap-4"><button type="button" disabled={page <= 1} onClick={() => { const next = page - 1; setPage(next); void loadEvents(filters, next); }} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => { const next = page + 1; setPage(next); void loadEvents(filters, next); }} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold disabled:opacity-40">Next</button></div>}
    </section>
  </main>;
}
