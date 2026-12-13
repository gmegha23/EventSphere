import { Link } from "react-router-dom";
import type { EventRecord } from "../../services/eventService";
import { eventDetailsPath, loginPathFor } from "../../services/navigation";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export function EventCard({ event, isAuthenticated = false }: { event: EventRecord; isAuthenticated?: boolean }) {
  const detailsPath = eventDetailsPath(event.id);
  const destination = isAuthenticated ? detailsPath : loginPathFor(detailsPath);
  return <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
    <Link to={destination} aria-label={"View " + event.title}>
      <div className="relative h-52 bg-gradient-to-br from-indigo-950 via-violet-900 to-indigo-600">
        {event.bannerUrl && <img src={event.bannerUrl} alt="" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />}
        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-indigo-950">{event.category}</span>
      </div>
    </Link>
    <div className="flex flex-1 flex-col p-5">
      <p className="text-sm font-semibold text-violet-700">{date(event.startsAt)}</p>
      <h2 className="mt-2 line-clamp-2 text-xl font-bold text-slate-900">{event.title}</h2>
      <p className="mt-2 text-sm text-slate-600">{event.venue.name} · {event.city}</p>
      <div className="mt-5 flex items-end justify-between gap-4">
        <div><p className="text-xs uppercase tracking-wide text-slate-500">Tickets from</p><p className="text-lg font-bold text-indigo-950">{money.format(event.ticketPrice)}</p></div>
        <p className="text-right text-sm text-slate-500">{event.availableSeats} seats left</p>
      </div>
      <Link to={destination} className="mt-auto inline-flex w-full justify-center rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white hover:bg-indigo-800">View Details</Link>
    </div>
  </article>;
}

export function EventSkeleton() {
  return <div aria-label="Loading event" className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="h-52 bg-slate-200" /><div className="space-y-3 p-5"><div className="h-3 w-1/3 rounded bg-slate-200" /><div className="h-6 w-4/5 rounded bg-slate-200" /><div className="h-4 w-1/2 rounded bg-slate-200" /><div className="h-10 rounded bg-slate-200" /></div></div>;
}
