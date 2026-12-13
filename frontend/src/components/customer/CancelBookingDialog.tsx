interface CancelBookingDialogProps {
  eventName: string;
  quantity: number;
  busy: boolean;
  error: string;
  onKeep: () => void;
  onConfirm: () => void;
}

export default function CancelBookingDialog({ eventName, quantity, busy, error, onKeep, onConfirm }: CancelBookingDialogProps) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onKeep(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="cancel-booking-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
      <p className="text-sm font-bold uppercase tracking-wide text-rose-700">Cancel booking</p>
      <h2 id="cancel-booking-title" className="mt-2 text-2xl font-black text-[#101735]">Are you sure?</h2>
      <p className="mt-3 leading-6 text-slate-600">Cancel <span className="font-bold text-slate-900">{quantity} {quantity === 1 ? "ticket" : "tickets"}</span> for <span className="font-bold text-slate-900">{eventName}</span>? The event seats will be made available again.</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={onKeep} className="rounded-xl border border-slate-300 px-4 py-3 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Keep Booking</button><button type="button" disabled={busy} onClick={onConfirm} className="rounded-xl bg-rose-700 px-4 py-3 font-bold text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-60">{busy ? "Cancelling…" : "Confirm Cancellation"}</button></div>
    </section>
  </div>;
}
