import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AdminShell } from "../../components/admin/AdminShell";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type AdminDashboardSummary } from "../../services/workflowService";

type RangePreset = "7days" | "30days" | "90days" | "thisYear" | "custom";
type DateRange = { from: string; to: string };
const dayMs = 86_400_000;
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const chartColors = ["#7357d9", "#06a77d", "#f59e0b", "#64748b", "#db5b75", "#3b82f6", "#14b8a6"];

function localDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function presetRange(preset: Exclude<RangePreset, "custom">): DateRange {
  const to = new Date();
  const from = new Date(to);
  if (preset === "thisYear") from.setMonth(0, 1);
  else from.setDate(from.getDate() - (preset === "7days" ? 6 : preset === "30days" ? 29 : 89));
  return { from: localDateInput(from), to: localDateInput(to) };
}
function monthTrend(data: AdminDashboardSummary["analytics"]["monthlyBookings"], range: DateRange) {
  const start = new Date(`${range.from}T00:00:00.000Z`);
  const end = new Date(`${range.to}T00:00:00.000Z`);
  const available = new Map(data.map((item) => [new Date(item.month).toISOString().slice(0, 7), item]));
  const months = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const lastMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  while (cursor <= lastMonth) {
    const key = cursor.toISOString().slice(0, 7);
    const item = available.get(key);
    months.push({ month: new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }).format(cursor), confirmedBookings: item?.confirmedBookings ?? 0, cancelledBookings: item?.cancelledBookings ?? 0, confirmedRevenue: (item?.confirmedRevenueMinor ?? 0) / 100 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}
function ChartEmpty({ children }: { children: string }) { return <div className="grid h-64 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center text-sm text-slate-500">{children}</div>; }
function ChartPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="mb-4"><h2 className="font-black text-[#101735]">{title}</h2><p className="mt-1 text-xs text-slate-500">{description}</p></div>{children}</section>;
}

export default function AdminDashboardPage() {
  const [preset, setPreset] = useState<RangePreset>("30days");
  const [period, setPeriod] = useState<DateRange>(() => presetRange("30days"));
  const [customFrom, setCustomFrom] = useState(() => presetRange("30days").from);
  const [customTo, setCustomTo] = useState(() => presetRange("30days").to);
  const [filterError, setFilterError] = useState("");
  const [data, setData] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await workflowApi.adminDashboard(period)); }
    catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [period]);
  useEffect(() => { void load(); }, [load, retry]);

  const onPresetChange = (value: RangePreset) => {
    setPreset(value); setFilterError("");
    if (value !== "custom") setPeriod(presetRange(value));
  };
  const applyCustomRange = () => {
    const start = new Date(`${customFrom}T00:00:00.000Z`).getTime();
    const end = new Date(`${customTo}T00:00:00.000Z`).getTime();
    if (!customFrom || !customTo || Number.isNaN(start) || Number.isNaN(end) || start > end) { setFilterError("Choose a valid start and end date."); return; }
    if (end - start + dayMs > 366 * dayMs) { setFilterError("Custom reporting ranges are limited to 366 days."); return; }
    setFilterError(""); setPeriod({ from: customFrom, to: customTo });
  };

  const trend = useMemo(() => data ? monthTrend(data.analytics.monthlyBookings, period) : [], [data, period]);
  const lifetime = data?.lifetime;
  const selectedPeriod = data?.period;
  const rangeLabel = `${dateFormat.format(new Date(`${period.from}T00:00:00`))} – ${dateFormat.format(new Date(`${period.to}T00:00:00`))}`;
  const lifetimeMetrics = lifetime ? [
    { label: "Total Customers", value: lifetime.totalCustomers, note: "All registered customer accounts", tone: "violet" },
    { label: "Total Organizers", value: lifetime.totalOrganizers, note: "All organizer accounts", tone: "indigo" },
    { label: "Pending Applications", value: lifetime.pendingOrganizerApplications, note: "Awaiting Admin review", tone: "amber" },
    { label: "Approved Organizers", value: lifetime.approvedOrganizers, note: "Approved applications", tone: "emerald" },
    { label: "Total Events", value: lifetime.totalEvents, note: "Across all event states", tone: "sky" },
    { label: "Published Events", value: lifetime.publishedEvents, note: "Visible on the public site", tone: "emerald" },
    { label: "Pending Event Reviews", value: lifetime.pendingEventReviews, note: "Awaiting a decision", tone: "amber" },
    { label: "Total Bookings", value: lifetime.totalBookings, note: "All booking statuses", tone: "violet" },
    { label: "Confirmed Bookings", value: lifetime.confirmedBookings, note: "All time", tone: "emerald" },
    { label: "Cancelled Bookings", value: lifetime.cancelledBookings, note: "All time", tone: "slate" },
    { label: "Confirmed Revenue", value: money.format(lifetime.confirmedRevenueMinor / 100), note: "Confirmed bookings only · lifetime", tone: "indigo" },
  ] : [];
  const periodMetrics = selectedPeriod ? [
    { label: "New Customers", value: selectedPeriod.newCustomers },
    { label: "Organizer Applications", value: selectedPeriod.newOrganizerApplications },
    { label: "New Events", value: selectedPeriod.newEvents },
    { label: "Events Published", value: selectedPeriod.publishedEvents },
    { label: "Bookings", value: selectedPeriod.totalBookings },
    { label: "Confirmed Bookings", value: selectedPeriod.confirmedBookings },
    { label: "Cancelled Bookings", value: selectedPeriod.cancelledBookings },
    { label: "Confirmed Revenue", value: money.format(selectedPeriod.confirmedRevenueMinor / 100) },
  ] : [];
  const statusData = data?.analytics.bookingStatusDistribution.map((item) => ({ name: item.status, value: item.bookings })) ?? [];
  const hasStatusData = statusData.some((item) => item.value > 0);

  return <AdminShell title="Dashboard overview">
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Reporting period</p><h2 className="mt-1 text-lg font-black text-[#101735]">{rangeLabel}</h2><p className="mt-1 text-sm text-slate-500">Charts, recent activity, and period metrics use this date range.</p></div><div className="flex flex-wrap items-end gap-3"><label className="text-xs font-bold text-slate-600">Date range<select aria-label="Date range" value={preset} onChange={(event) => onPresetChange(event.target.value as RangePreset)} className="mt-1 block min-w-44 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-[#101735]"><option value="7days">Last 7 days</option><option value="30days">Last 30 days</option><option value="90days">Last 90 days</option><option value="thisYear">This year</option><option value="custom">Custom range</option></select></label>{preset === "custom" && <><label className="text-xs font-bold text-slate-600">From<input aria-label="Custom start date" type="date" value={customFrom} max={customTo || undefined} onChange={(event) => setCustomFrom(event.target.value)} className="mt-1 block rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><label className="text-xs font-bold text-slate-600">To<input aria-label="Custom end date" type="date" value={customTo} min={customFrom || undefined} onChange={(event) => setCustomTo(event.target.value)} className="mt-1 block rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><button type="button" onClick={applyCustomRange} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-800">Apply</button></>}</div></div>
      {filterError && <p role="alert" className="mt-3 text-sm text-rose-700">{filterError}</p>}
    </section>

    {loading && <div role="status" aria-label="Loading dashboard analytics" className="space-y-5"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div><div className="grid gap-4 xl:grid-cols-2"><div className="h-80 animate-pulse rounded-2xl bg-white" /><div className="h-80 animate-pulse rounded-2xl bg-white" /></div></div>}
    {!loading && error && <div className="rounded-2xl border border-rose-200 bg-white p-7 text-center"><h2 className="font-black text-[#101735]">Dashboard analytics could not be loaded</h2><p role="alert" className="mt-2 text-sm text-rose-700">{error}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white">Retry</button></div>}
    {!loading && !error && data && <>
      <section aria-label="Lifetime platform totals" className="mb-7"><div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Platform overview</p><h2 className="mt-1 text-lg font-black text-[#101735]">Lifetime totals</h2></div><p className="text-xs text-slate-500">Current account, event, and all-time booking totals</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{lifetimeMetrics.map((metric) => <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{metric.label}</p><span className={`h-2.5 w-2.5 rounded-full ${metric.tone === "emerald" ? "bg-emerald-500" : metric.tone === "amber" ? "bg-amber-400" : metric.tone === "slate" ? "bg-slate-400" : metric.tone === "sky" ? "bg-sky-500" : metric.tone === "indigo" ? "bg-indigo-500" : "bg-violet-500"}`} /></div><p className="mt-3 text-2xl font-black tracking-tight text-[#101735]">{typeof metric.value === "number" ? metric.value.toLocaleString() : metric.value}</p><p className="mt-1 text-xs text-slate-500">{metric.note}</p></article>)}</div></section>

      <section aria-label="Selected period totals" className="mb-7 rounded-2xl border border-violet-100 bg-violet-50/50 p-4 sm:p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Selected period</p><h2 className="mt-1 text-lg font-black text-[#101735]">Activity from {rangeLabel}</h2></div><span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-800">{period.from} – {period.to}</span></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{periodMetrics.map((metric) => <article key={metric.label} className="rounded-xl border border-violet-100 bg-white p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{metric.label}</p><p className="mt-2 text-xl font-black text-[#101735]">{typeof metric.value === "number" ? metric.value.toLocaleString() : metric.value}</p></article>)}</div></section>

      <section aria-label="Platform analytics" className="grid gap-4 xl:grid-cols-2">
        <ChartPanel title="Monthly booking trends" description="Bookings created during the selected reporting period.">{trend.some((item) => item.confirmedBookings + item.cancelledBookings > 0) ? <div className="h-64" role="img" aria-label="Monthly confirmed and cancelled booking trends"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}><CartesianGrid stroke="#eef0f6" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><Tooltip /><Legend /><Bar dataKey="confirmedBookings" name="Confirmed" fill="#7357d9" radius={[5, 5, 0, 0]} /><Bar dataKey="cancelledBookings" name="Cancelled" fill="#cbd5e1" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty>No booking trends are available in this period.</ChartEmpty>}</ChartPanel>
        <ChartPanel title="Monthly confirmed revenue" description="Revenue includes confirmed bookings only.">{trend.some((item) => item.confirmedRevenue > 0) ? <div className="h-64" role="img" aria-label="Monthly confirmed booking revenue"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 8, right: 10, bottom: 0, left: 4 }}><CartesianGrid stroke="#eef0f6" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} /><YAxis tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} /><Tooltip formatter={(value) => money.format(Number(value))} /><Area type="monotone" dataKey="confirmedRevenue" name="Confirmed revenue" stroke="#7357d9" fill="#7357d9" fillOpacity={0.18} strokeWidth={3} /></AreaChart></ResponsiveContainer></div> : <ChartEmpty>No confirmed revenue is available in this period.</ChartEmpty>}</ChartPanel>
        <ChartPanel title="Booking status distribution" description="Status counts for bookings created in the selected period.">{hasStatusData ? <div className="h-64" role="img" aria-label="Booking status distribution"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={statusData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={92} paddingAngle={3}>{statusData.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div> : <ChartEmpty>No booking statuses are available in this period.</ChartEmpty>}</ChartPanel>
        <ChartPanel title="Bookings by event category" description="Category counts based on bookings created in this period.">{data.analytics.eventCategoryDistribution.length ? <div className="h-64" role="img" aria-label="Booking distribution by event category"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.analytics.eventCategoryDistribution} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}><CartesianGrid stroke="#eef0f6" horizontal={false} /><XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="category" width={110} axisLine={false} tickLine={false} tick={{ fill: "#475569", fontSize: 11 }} /><Tooltip /><Bar dataKey="bookings" name="Bookings" fill="#8b75e8" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty>No category activity is available in this period.</ChartEmpty>}</ChartPanel>
        <ChartPanel title="Top 5 events by ticket sales" description="Confirmed ticket quantities in the selected period.">{data.analytics.topEventsByTickets.length ? <div className="h-64" role="img" aria-label="Top events by confirmed tickets sold"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.analytics.topEventsByTickets} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}><CartesianGrid stroke="#eef0f6" horizontal={false} /><XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="title" width={130} axisLine={false} tickLine={false} tick={{ fill: "#475569", fontSize: 11 }} /><Tooltip /><Bar dataKey="ticketQuantity" name="Tickets sold" fill="#7357d9" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty>No confirmed ticket sales are available in this period.</ChartEmpty>}</ChartPanel>
        <ChartPanel title="Top 5 organizers by revenue" description="Confirmed booking revenue in the selected period.">{data.analytics.topOrganizersByRevenue.length ? <div className="h-64" role="img" aria-label="Top organizers by confirmed booking revenue"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.analytics.topOrganizersByRevenue} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}><CartesianGrid stroke="#eef0f6" horizontal={false} /><XAxis type="number" tickFormatter={(value: number) => { const rupees = value / 100; return rupees >= 100000 ? `₹${Math.round(rupees / 100000)}L` : rupees >= 1000 ? `₹${Math.round(rupees / 1000)}k` : `₹${Math.round(rupees)}`; }} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" width={130} axisLine={false} tickLine={false} tick={{ fill: "#475569", fontSize: 11 }} /><Tooltip formatter={(value) => money.format(Number(value) / 100)} /><Bar dataKey="confirmedRevenueMinor" name="Confirmed revenue" fill="#10a77d" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty>No confirmed organizer revenue is available in this period.</ChartEmpty>}</ChartPanel>
      </section>

      <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Platform activity</p><h2 className="mt-1 text-lg font-black text-[#101735]">Recent activity</h2><p className="mt-1 text-sm text-slate-500">Recorded activity within {rangeLabel}.</p></div><Link to="/admin/bookings" className="text-sm font-bold text-violet-700 hover:text-violet-900">Open all bookings →</Link></div>{data.recentActivity.length ? <ol className="grid gap-3 sm:grid-cols-2">{data.recentActivity.map((item) => <li key={item.id} className="flex min-w-0 gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-4"><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.type.includes("CANCEL") || item.type.includes("REJECT") ? "bg-rose-500" : item.type.includes("APPROVED") ? "bg-emerald-500" : "bg-violet-500"}`} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1"><p className="text-sm font-bold text-[#101735]">{item.title}</p>{item.status && <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">{item.status}</span>}</div><p className="mt-1 truncate text-sm text-slate-600">{item.description}</p><time className="mt-2 block text-xs text-slate-400" dateTime={item.occurredAt}>{item.occurredAt ? dateTimeFormat.format(new Date(item.occurredAt)) : "Date unavailable"}</time></div></li>)}</ol> : <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center"><h3 className="font-bold text-[#101735]">No recent activity</h3><p className="mt-1 text-sm text-slate-500">Platform activity recorded during this reporting period will appear here.</p></div>}</section>
    </>}
  </AdminShell>;
}
