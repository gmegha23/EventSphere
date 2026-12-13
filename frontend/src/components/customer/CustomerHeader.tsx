import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { useInsideCustomerLayout } from "./CustomerLayout";

export default function CustomerHeader() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const insideWorkspace = useInsideCustomerLayout();
  if (user?.role !== "CUSTOMER" || insideWorkspace) return null;
  const bookingsActive = location.pathname === "/customer/bookings" || location.pathname.startsWith("/customer/bookings/");
  const exploreActive = location.pathname === "/events";

  return <header className="border-b border-white/10 bg-[#101735] text-white shadow-sm">
    <nav aria-label="Customer navigation" className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 lg:px-8">
      <Link to="/" aria-label="EventSphere home" className="order-1 mr-auto shrink-0 text-xl font-black tracking-tight sm:order-none sm:mr-0">Event<span className="text-violet-300">Sphere</span></Link>
      <div className="order-2 flex w-full flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold sm:order-none sm:w-auto">
        <Link to="/" className="text-slate-200 transition hover:text-white">Home</Link>
        <Link to="/events" aria-current={exploreActive ? "page" : undefined} className={exploreActive ? "text-violet-200" : "text-slate-200 transition hover:text-white"}>Explore Events</Link>
        <Link to="/customer/bookings" aria-current={bookingsActive ? "page" : undefined} className={`rounded-lg px-2 py-1 transition ${bookingsActive ? "bg-violet-500/20 text-violet-200" : "text-slate-200 hover:text-white"}`}>My Bookings</Link>
      </div>
      <details className="relative order-3 ml-auto shrink-0 sm:order-none sm:ml-0">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-sm font-bold hover:bg-white/10"><span className="max-w-32 truncate">{user.name}</span><span aria-hidden="true" className="text-violet-300">⌄</span></summary>
        <div className="absolute right-0 z-30 mt-2 min-w-48 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl">
          <Link to="/customer/dashboard" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-50">Customer Dashboard</Link>
          <Link to="/customer/profile" aria-current={location.pathname === "/customer/profile" ? "page" : undefined} className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Profile settings</Link>
          <button type="button" onClick={() => void logout()} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">Sign out</button>
        </div>
      </details>
    </nav>
  </header>;
}
