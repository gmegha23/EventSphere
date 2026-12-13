import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AdminShell } from "../../components/admin/AdminShell";
import { getErrorMessage } from "../../services/authService";
import { createCsv, downloadCsv } from "../../services/adminReportsCsv";
import { workflowApi, type AdminBooking, type AdminBookingsResponse, type AdminEventReportRow, type AdminOrganizerReportRow, type AdminReportPage, type AdminRevenueReport } from "../../services/workflowService";

type Category = "events" | "organizers" | "bookings" | "revenue";
type Preset = "7days" | "30days" | "90days" | "year" | "custom";
const categories: Array<{ id: Category; label: string; description: string }> = [
  { id: "events", label: "Event Reports", description: "Capacity, ticket sales and booking activity by event." },
  { id: "organizers", label: "Organizer Reports", description: "Approval standing, event portfolio and confirmed sales." },
  { id: "bookings", label: "Booking Reports", description: "Searchable booking records for the selected period." },
  { id: "revenue", label: "Revenue Reports", description: "Gross confirmed booking amounts across events and organizers." },
];
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const dateOnly = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const pageSize = 20;
function money(minor: number) { return currency.format(minor / 100); }
function localDate(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; }
function presetRange(preset: Exclude<Preset, "custom">) {
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  if (preset === "year") start.setMonth(0, 1);
  else start.setDate(start.getDate() - (preset === "7days" ? 6 : preset === "30days" ? 29 : 89));
  return { from: localDate(start), to: localDate(end) };
}
function statusClass(status: string) {
  return status === "CONFIRMED" || status === "APPROVED" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : status === "CANCELLED" || status === "REJECTED" ? "bg-slate-100 text-slate-700 ring-slate-200" : "bg-amber-50 text-amber-800 ring-amber-200";
}
function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (page: number) => void }) {
  return <div className="mt-5 flex items-center justify-end gap-2 print:hidden"><span className="mr-2 text-xs text-slate-500">Page {page} of {Math.max(pages, 1)}</span><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-40">Previous</button><button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-40">Next</button></div>;
}
function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="hidden overflow-x-auto rounded-xl border border-slate-200 lg:block"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{headers.map((header) => <th key={header} className="px-3 py-3 font-bold">{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{children}</tbody></table></div>;
}
function MobileCards({ children }: { children: ReactNode }) { return <div className="grid gap-3 lg:hidden">{children}</div>; }

export default function AdminReportsPage() {
  const initial = useMemo(() => presetRange("30days"), []);
  const [category, setCategory] = useState<Category>("events");
  const [preset, setPreset] = useState<Preset>("30days");
  const [fromDraft, setFromDraft] = useState(initial.from);
  const [toDraft, setToDraft] = useState(initial.to);
  const [period, setPeriod] = useState(initial);
  const [rangeError, setRangeError] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [filters, setFilters] = useState({ q: "", status: "" });
  const [page, setPage] = useState(1);
  const [eventRows, setEventRows] = useState<AdminEventReportRow[]>([]);
  const [organizerRows, setOrganizerRows] = useState<AdminOrganizerReportRow[]>([]);
  const [bookingRows, setBookingRows] = useState<AdminBooking[]>([]);
  const [revenue, setRevenue] = useState<AdminRevenueReport | null>(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (category === "events") {
        const response = await workflowApi.adminEventReport({ ...period, q: filters.q || undefined, page, limit: pageSize });
        setEventRows(response.data); setTotal(response.pagination.total); setPages(response.pagination.pages);
      } else if (category === "organizers") {
        const response = await workflowApi.adminOrganizerReport({ ...period, q: filters.q || undefined, status: (filters.status || undefined) as AdminOrganizerReportRow["status"] | undefined, page, limit: pageSize });
        setOrganizerRows(response.data); setTotal(response.pagination.total); setPages(response.pagination.pages);
      } else if (category === "bookings") {
        const response = await workflowApi.adminBookings({ q: filters.q || undefined, status: (filters.status || undefined) as AdminBooking["status"] | undefined, from: new Date(`${period.from}T00:00:00.000Z`).toISOString(), to: new Date(`${period.to}T23:59:59.999Z`).toISOString(), page, limit: pageSize });
        setBookingRows(response.data); setTotal(response.pagination.total); setPages(response.pagination.pages);
      } else {
        const response = await workflowApi.adminRevenueReport(period);
        setRevenue(response); setTotal(response.revenueByEvent.length); setPages(1);
      }
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [category, filters, page, period]);
  useEffect(() => { void load(); }, [load, retry]);

  const updatePreset = (value: Preset) => {
    setPreset(value); setRangeError("");
    if (value !== "custom") {
      const next = presetRange(value); setFromDraft(next.from); setToDraft(next.to); setPeriod(next); setPage(1);
    }
  };
  const applyRange = (event: FormEvent) => {
    event.preventDefault();
    if (!fromDraft || !toDraft || fromDraft > toDraft) { setRangeError("Choose a valid start and end date."); return; }
    if ((Date.parse(`${toDraft}T00:00:00Z`) - Date.parse(`${fromDraft}T00:00:00Z`)) / 86_400_000 >= 366) { setRangeError("Custom reports are limited to 366 days."); return; }
    setRangeError(""); setPeriod({ from: fromDraft, to: toDraft }); setPage(1);
  };
  const applyFilters = (event: FormEvent) => { event.preventDefault(); setFilters({ q: searchDraft.trim(), status: statusDraft }); setPage(1); };
  const clearFilters = () => { setSearchDraft(""); setStatusDraft(""); setFilters({ q: "", status: "" }); setPage(1); };

  const exportReport = async () => {
    setExporting(true);
    try {
      let csv = "";
      if (category === "revenue") {
        const data = revenue ?? await workflowApi.adminRevenueReport(period);
        const rows: unknown[][] = [["Reporting period", `${data.reportingPeriod.from} – ${data.reportingPeriod.to}`], ["Gross confirmed booking amount (INR)", money(data.grossConfirmedBookingAmountMinor)], ["Payment settlement data available", "No"]];
        const monthlyRows = data.monthlyRevenue.map((row) => [dateOnly.format(new Date(row.month)), money(row.confirmedRevenueMinor)]);
        const eventRows = data.revenueByEvent.map((row) => [row.title, row.confirmedBookings, money(row.confirmedRevenueMinor)]);
        const organizerRows = data.revenueByOrganizer.map((row) => [row.name, row.organizationName ?? "", row.confirmedBookings, money(row.confirmedRevenueMinor)]);
        const statusRows = data.bookingStatusDistribution.map((row) => [row.status, row.bookings]);
        csv = createCsv(["Report", "Value"], rows);
        csv += `\r\n\r\n${createCsv(["Month", "Gross confirmed booking amount (INR)"], monthlyRows)}`;
        csv += `\r\n\r\n${createCsv(["Event", "Confirmed bookings", "Gross confirmed booking amount (INR)"], eventRows)}`;
        csv += `\r\n\r\n${createCsv(["Organizer", "Organization", "Confirmed bookings", "Gross confirmed booking amount (INR)"], organizerRows)}`;
        csv += `\r\n\r\n${createCsv(["Booking status", "Bookings"], statusRows)}`;
      } else {
        const all: Array<AdminEventReportRow | AdminOrganizerReportRow | AdminBooking> = [];
        let current = 1; let last = 1;
        do {
          let response: AdminReportPage<AdminEventReportRow | AdminOrganizerReportRow> | AdminBookingsResponse;
          if (category === "events") response = await workflowApi.adminEventReport({ ...period, q: filters.q || undefined, page: current, limit: 100 });
          else if (category === "organizers") response = await workflowApi.adminOrganizerReport({ ...period, q: filters.q || undefined, status: (filters.status || undefined) as AdminOrganizerReportRow["status"] | undefined, page: current, limit: 100 });
          else response = await workflowApi.adminBookings({ q: filters.q || undefined, status: (filters.status || undefined) as AdminBooking["status"] | undefined, from: new Date(`${period.from}T00:00:00.000Z`).toISOString(), to: new Date(`${period.to}T23:59:59.999Z`).toISOString(), page: current, limit: 100 });
          all.push(...response.data as Array<AdminEventReportRow | AdminOrganizerReportRow | AdminBooking>); last = response.pagination.pages; current += 1;
        } while (current <= last);
        if (category === "events") csv = createCsv(["Event", "Category", "Organizer", "Event date", "Venue", "Capacity", "Tickets sold in period", "Available seats", "Confirmed bookings", "Cancelled bookings", "Gross confirmed booking amount (INR)"], (all as AdminEventReportRow[]).map((row) => [row.title, row.category, row.organizerName, row.startsAt, row.venue, row.capacity, row.ticketsSold, row.availableSeats, row.confirmedBookings, row.cancelledBookings, money(row.confirmedRevenueMinor)]));
        else if (category === "organizers") csv = createCsv(["Organizer", "Organization", "Approval status", "Total events", "Published events", "Confirmed bookings in period", "Gross confirmed booking amount (INR)"], (all as AdminOrganizerReportRow[]).map((row) => [row.name, row.organizationName, row.status, row.totalEvents, row.publishedEvents, row.confirmedBookings, money(row.confirmedRevenueMinor)]));
        else csv = createCsv(["Booking reference", "Customer", "Customer email", "Event", "Organizer", "Ticket quantity", "Total amount", "Currency", "Booking date", "Status"], (all as AdminBooking[]).map((row) => [row.reference, row.customer.name, row.customer.email, row.event.title, row.organizer.name, row.ticketQuantity, (row.totalMinor / 100).toFixed(2), row.currency, row.bookedAt, row.status]));
      }
      downloadCsv(`eventsphere-${category}-report-${period.from}-to-${period.to}.csv`, csv);
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setExporting(false); }
  };

  const selected = categories.find(({ id }) => id === category)!;
  const filtered = Boolean(filters.q || filters.status);
  return <AdminShell title="Reports & Analytics">
    <section className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Platform reporting</p><h2 className="mt-1 text-lg font-black text-[#101735]">Reports built from live booking and event data</h2><p className="mt-1 text-sm text-slate-500">Booking and revenue measures use the selected booking date range.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => window.print()} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Print report</button><button onClick={() => void exportReport()} disabled={loading || exporting} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50">{exporting ? "Preparing CSV…" : "Export CSV"}</button></div></section>
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 print:hidden"><div className="grid gap-3 md:grid-cols-[minmax(12rem,0.8fr)_1fr]"><label className="text-xs font-bold text-slate-600">Reporting period<select aria-label="Reporting period" value={preset} onChange={(event) => updatePreset(event.target.value as Preset)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="7days">Last 7 days</option><option value="30days">Last 30 days</option><option value="90days">Last 90 days</option><option value="year">This year</option><option value="custom">Custom date range</option></select></label>{preset === "custom" && <form onSubmit={applyRange} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs font-bold text-slate-600">From<input aria-label="Custom report start date" type="date" value={fromDraft} max={toDraft || undefined} onChange={(event) => setFromDraft(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><label className="text-xs font-bold text-slate-600">To<input aria-label="Custom report end date" type="date" value={toDraft} min={fromDraft || undefined} onChange={(event) => setToDraft(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><button className="self-end rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Apply</button></form>}</div>{rangeError && <p role="alert" className="mt-3 text-sm text-rose-700">{rangeError}</p>}<p className="mt-3 text-xs text-slate-500">Active range: {period.from} – {period.to} (UTC)</p></section>
    <div role="tablist" aria-label="Report categories" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 print:hidden">{categories.map((item) => <button key={item.id} role="tab" aria-selected={category === item.id} onClick={() => { setCategory(item.id); setPage(1); }} className={`rounded-xl border px-3 py-3 text-left text-sm font-bold transition ${category === item.id ? "border-violet-300 bg-violet-50 text-violet-800 shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-violet-200"}`}>{item.label}</button>)}</div>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-black text-[#101735]">{selected.label}</h2><p className="mt-1 text-sm text-slate-500">{selected.description}</p></div>{category !== "revenue" && <p className="text-xs text-slate-500">{total.toLocaleString()} matching records</p>}</div>
      {category !== "revenue" && <form onSubmit={applyFilters} className="mb-4 grid gap-3 border-b border-slate-100 pb-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"><label className="text-xs font-bold text-slate-600">Search<input aria-label="Search report" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder={category === "bookings" ? "Reference, customer, email, or event" : category === "events" ? "Event title" : "Organizer or organization"} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label>{category !== "events" && <label className="text-xs font-bold text-slate-600">Status<select aria-label="Report status" value={statusDraft} onChange={(event) => setStatusDraft(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">All statuses</option>{(category === "bookings" ? ["PENDING", "CONFIRMED", "CANCELLED", "EXPIRED"] : ["PENDING", "APPROVED", "REJECTED"]).map((status) => <option key={status}>{status}</option>)}</select></label>}<div className="flex gap-2 self-end"><button className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Apply</button><button type="button" onClick={clearFilters} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Clear</button></div></form>}
      {loading && <div role="status" aria-label="Loading report" className="rounded-2xl border bg-slate-50 p-10 text-center text-sm text-slate-600">Loading report data…</div>}
      {!loading && error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center"><h3 className="font-black text-[#101735]">Report could not be loaded</h3><p role="alert" className="mt-2 text-sm text-rose-800">{error}</p><button onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
      {!loading && !error && category !== "revenue" && total === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center"><h3 className="font-black text-[#101735]">{filtered ? "No report rows match these filters" : "No report data for this period"}</h3><p className="mt-1 text-sm text-slate-600">Try another date range or clear the report filters.</p></div>}
      {!loading && !error && category === "events" && eventRows.length > 0 && <>
        <Table headers={["Event", "Organizer", "Date · Venue", "Capacity", "Tickets sold · available", "Bookings", "Gross confirmed"]}>{eventRows.map((row) => <tr key={row.id}><td className="px-3 py-3"><p className="font-bold text-[#101735]">{row.title}</p><p className="text-xs text-slate-500">{row.category}</p></td><td className="px-3 py-3">{row.organizerName}</td><td className="px-3 py-3 text-xs">{dateTime.format(new Date(row.startsAt))}<span className="block text-slate-500">{row.venue}{row.city ? `, ${row.city}` : ""}</span></td><td className="px-3 py-3">{row.capacity.toLocaleString()}</td><td className="px-3 py-3">{row.ticketsSold.toLocaleString()} · {row.availableSeats.toLocaleString()}<span className="block text-[10px] text-slate-500">Sold in selected period</span></td><td className="px-3 py-3"><span className="text-emerald-700">{row.confirmedBookings} confirmed</span><span className="block text-xs text-slate-500">{row.cancelledBookings} cancelled</span></td><td className="px-3 py-3 font-bold">{money(row.confirmedRevenueMinor)}</td></tr>)}</Table>
        <MobileCards>{eventRows.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex justify-between gap-2"><div><h3 className="font-bold text-[#101735]">{row.title}</h3><p className="text-xs text-slate-500">{row.category} · {row.organizerName}</p></div><strong className="shrink-0 text-sm">{money(row.confirmedRevenueMinor)}</strong></div><dl className="mt-3 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Event date</dt><dd>{dateTime.format(new Date(row.startsAt))}</dd></div><div><dt className="text-xs text-slate-500">Venue</dt><dd>{row.venue}</dd></div><div><dt className="text-xs text-slate-500">Capacity</dt><dd>{row.capacity}</dd></div><div><dt className="text-xs text-slate-500">Tickets sold in period · available now</dt><dd>{row.ticketsSold} · {row.availableSeats}</dd></div><div><dt className="text-xs text-slate-500">Bookings</dt><dd>{row.confirmedBookings} confirmed · {row.cancelledBookings} cancelled</dd></div></dl></article>)}</MobileCards>
        <Pager page={page} pages={pages} setPage={setPage} />
      </>}
      {!loading && !error && category === "organizers" && organizerRows.length > 0 && <>
        <Table headers={["Organizer", "Approval", "Events", "Confirmed bookings", "Gross confirmed"]}>{organizerRows.map((row) => <tr key={row.id}><td className="px-3 py-3"><p className="font-bold text-[#101735]">{row.name}</p><p className="text-xs text-slate-500">{row.organizationName}</p></td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusClass(row.status)}`}>{row.status}</span></td><td className="px-3 py-3">{row.totalEvents} total<span className="block text-xs text-slate-500">{row.publishedEvents} published</span></td><td className="px-3 py-3">{row.confirmedBookings}</td><td className="px-3 py-3 font-bold">{money(row.confirmedRevenueMinor)}</td></tr>)}</Table>
        <MobileCards>{organizerRows.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-[#101735]">{row.name}</h3><p className="text-sm text-slate-500">{row.organizationName}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusClass(row.status)}`}>{row.status}</span></div><div className="mt-3 grid grid-cols-2 gap-3 text-sm"><p><span className="block text-xs text-slate-500">Events</span>{row.totalEvents} total · {row.publishedEvents} published</p><p><span className="block text-xs text-slate-500">Confirmed bookings</span>{row.confirmedBookings}</p><p className="col-span-2"><span className="block text-xs text-slate-500">Gross confirmed amount in period</span><strong>{money(row.confirmedRevenueMinor)}</strong></p></div></article>)}</MobileCards>
        <Pager page={page} pages={pages} setPage={setPage} />
      </>}
      {!loading && !error && category === "bookings" && bookingRows.length > 0 && <>
        <Table headers={["Reference", "Customer", "Event · Organizer", "Tickets", "Total amount", "Date", "Status"]}>{bookingRows.map((row) => <tr key={row.id}><td className="px-3 py-3 font-mono text-xs font-bold text-violet-700">{row.reference}</td><td className="px-3 py-3"><p className="font-bold">{row.customer.name}</p><p className="text-xs text-slate-500">{row.customer.email}</p></td><td className="px-3 py-3"><p className="font-bold">{row.event.title}</p><p className="text-xs text-slate-500">{row.organizer.name}</p></td><td className="px-3 py-3">{row.ticketQuantity}</td><td className="px-3 py-3 font-bold">{money(row.totalMinor)}</td><td className="px-3 py-3 text-xs">{row.bookedAt ? dateTime.format(new Date(row.bookedAt)) : "—"}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusClass(row.status)}`}>{row.status}</span></td></tr>)}</Table>
        <MobileCards>{bookingRows.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex justify-between gap-2"><p className="font-mono text-sm font-bold text-violet-700">{row.reference}</p><span className={`h-fit rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${statusClass(row.status)}`}>{row.status}</span></div><p className="mt-2 font-bold text-[#101735]">{row.customer.name}</p><p className="break-all text-xs text-slate-500">{row.customer.email}</p><p className="mt-2 text-sm">{row.event.title} · {row.organizer.name}</p><p className="mt-1 text-sm">{row.ticketQuantity} tickets · {money(row.totalMinor)}</p><p className="mt-1 text-xs text-slate-500">{row.bookedAt ? dateTime.format(new Date(row.bookedAt)) : "Date unavailable"}</p></article>)}</MobileCards>
        <Pager page={page} pages={pages} setPage={setPage} />
      </>}
      {!loading && !error && category === "revenue" && revenue && <>
        <div className="mb-5 grid gap-3 sm:grid-cols-2"><article className="rounded-xl border border-violet-100 bg-violet-50/60 p-4"><p className="text-xs font-bold uppercase tracking-wide text-violet-700">Gross confirmed booking amounts</p><p className="mt-2 text-2xl font-black text-[#101735]">{money(revenue.grossConfirmedBookingAmountMinor)}</p><p className="mt-1 text-xs text-slate-500">Selected period · confirmed bookings only</p></article><article className="rounded-xl border border-amber-100 bg-amber-50/60 p-4"><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Payment settlement</p><p className="mt-2 font-black text-[#101735]">Not available</p><p className="mt-1 text-xs text-slate-600">These amounts are booking totals; they do not represent received payments or profit.</p></article></div>
        <div className="grid gap-4 xl:grid-cols-2"><section className="rounded-xl border border-slate-200 p-4"><h3 className="font-black text-[#101735]">Gross confirmed revenue by month</h3>{revenue.monthlyRevenue.length ? <div className="mt-4 space-y-3">{revenue.monthlyRevenue.map((row) => { const maximum = Math.max(...revenue.monthlyRevenue.map((item) => item.confirmedRevenueMinor), 1); return <div key={row.month} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-xs"><span>{dateOnly.format(new Date(row.month))}</span><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-600" style={{ width: `${Math.max(row.confirmedRevenueMinor / maximum * 100, row.confirmedRevenueMinor ? 2 : 0)}%` }} /></div><strong>{money(row.confirmedRevenueMinor)}</strong></div>; })}</div> : <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">No confirmed revenue for this period.</p>}</section>
          <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-black text-[#101735]">Booking status breakdown</h3>{revenue.bookingStatusDistribution.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{revenue.bookingStatusDistribution.map((row) => <div key={row.status} className="flex items-center justify-between rounded-lg bg-slate-50 p-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ring-1 ${statusClass(row.status)}`}>{row.status}</span><strong className="text-lg">{row.bookings}</strong></div>)}</div> : <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">No bookings for this period.</p>}</section>
          <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-black text-[#101735]">Revenue by event</h3>{revenue.revenueByEvent.length ? <div className="mt-3 max-h-96 overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0 bg-white text-left text-xs text-slate-500"><tr><th className="py-2">Event</th><th>Bookings</th><th className="text-right">Gross confirmed</th></tr></thead><tbody>{revenue.revenueByEvent.map((row) => <tr key={row.eventId} className="border-t"><td className="py-2 pr-2 font-semibold">{row.title}</td><td>{row.confirmedBookings}</td><td className="text-right font-bold">{money(row.confirmedRevenueMinor)}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">No event revenue for this period.</p>}</section>
          <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-black text-[#101735]">Revenue by organizer</h3>{revenue.revenueByOrganizer.length ? <div className="mt-3 max-h-96 overflow-auto"><table className="w-full text-sm"><thead className="sticky top-0 bg-white text-left text-xs text-slate-500"><tr><th className="py-2">Organizer</th><th>Bookings</th><th className="text-right">Gross confirmed</th></tr></thead><tbody>{revenue.revenueByOrganizer.map((row) => <tr key={row.organizerId} className="border-t"><td className="py-2 pr-2"><span className="block font-semibold">{row.name}</span><span className="text-xs text-slate-500">{row.organizationName}</span></td><td>{row.confirmedBookings}</td><td className="text-right font-bold">{money(row.confirmedRevenueMinor)}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">No organizer revenue for this period.</p>}</section>
        </div>
      </>}
    </section>
    <style>{"@media print { body { background: white !important; } aside, header, nav, button, form { display: none !important; } main { padding: 0 !important; } main > div { max-width: none !important; } section { break-inside: avoid; box-shadow: none !important; } .lg\\:block { display: block !important; } .lg\\:hidden { display: none !important; } }"}</style>
  </AdminShell>;
}
