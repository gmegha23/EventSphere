import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AdminShell } from "../../components/admin/AdminShell";
import { getErrorMessage } from "../../services/authService";
import { workflowApi, type AdminCustomer } from "../../services/workflowService";

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"" | "ACTIVE" | "SUSPENDED">("");
  const [applied, setApplied] = useState({ q: "", status: "" as "" | "ACTIVE" | "SUSPENDED" });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await workflowApi.customers({ q: applied.q || undefined, status: applied.status || undefined, page, limit: 20 });
      setCustomers(result.data); setTotal(result.pagination.total); setPages(Math.max(1, result.pagination.pages));
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setLoading(false); }
  }, [applied, page]);
  useEffect(() => { void load(); }, [load]);

  const submit = (event: FormEvent) => { event.preventDefault(); setPage(1); setApplied({ q: query.trim(), status }); };

  return <AdminShell title="Customer management">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">Accounts</p><h2 className="mt-1 text-xl font-black text-[#101735]">Customers</h2><p className="mt-1 text-sm text-slate-500">Search and manage customer accounts. {total.toLocaleString()} total.</p></div></div>
      <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-[minmax(15rem,1fr)_12rem_auto]">
        <label className="sr-only" htmlFor="customer-search">Search customers</label><input id="customer-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or email" className="rounded-xl border border-slate-300 px-4 py-2.5 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100" />
        <label className="sr-only" htmlFor="customer-status">Account status</label><select id="customer-status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="rounded-xl border border-slate-300 px-3 py-2.5"><option value="">All account statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option></select>
        <button className="rounded-xl bg-violet-700 px-5 py-2.5 font-bold text-white transition hover:bg-violet-800">Apply filters</button>
      </form>
      {error && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4"><p role="alert" className="text-sm text-rose-800">{error}</p><button type="button" onClick={() => void load()} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-bold text-rose-800">Retry</button></div>}
      {loading ? <div role="status" aria-label="Loading customers" className="mt-5 grid gap-3">{[1, 2, 3, 4].map((row) => <div key={row} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}</div> : !error && customers.length > 0 ? <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Registered</th><th className="px-4 py-3">Bookings</th><th className="px-4 py-3">Account status</th><th className="px-4 py-3 text-right">Details</th></tr></thead><tbody className="divide-y divide-slate-100">{customers.map((customer) => <tr key={customer.id} className="hover:bg-slate-50"><td className="px-4 py-4"><p className="font-bold text-[#101735]">{customer.name}</p><p className="mt-0.5 text-slate-500">{customer.email}</p></td><td className="px-4 py-4 text-slate-600">{customer.registeredAt ? dateFormat.format(new Date(customer.registeredAt)) : "—"}</td><td className="px-4 py-4 font-semibold text-slate-700">{customer.totalBookings}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${customer.isBlocked ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>{customer.accountStatus}</span></td><td className="px-4 py-4 text-right"><Link to={`/admin/customers/${encodeURIComponent(customer.id)}`} className="font-bold text-violet-700 hover:text-violet-900">View customer</Link></td></tr>)}</tbody></table></div> : !error && <div className="mt-5 rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center"><h3 className="font-bold text-[#101735]">No customers found</h3><p className="mt-1 text-sm text-slate-500">Try another search or account-status filter.</p></div>}
      {!loading && !error && pages > 1 && <div className="mt-4 flex items-center justify-center gap-4"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-4 py-2 font-semibold disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-4 py-2 font-semibold disabled:opacity-40">Next</button></div>}
    </section>
  </AdminShell>;
}
