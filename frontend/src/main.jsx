import {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';

const box = 'rounded border border-indigo-300 bg-white px-3 py-2 min-w-0';
const btn = 'rounded bg-indigo-700 px-4 py-2 font-semibold text-white disabled:bg-slate-400';
const form = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };
const when = d => new Date(d).toLocaleString();

function App() {
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem('auth')));
  const [page, setPage] = useState('events');
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(null);

  const save = a => { localStorage.setItem('auth', JSON.stringify(a)); setAuth(a); setItems([]); setPage('events'); };
  async function api(path, method = 'GET', body) {
    const r = await fetch('/api' + path, {method, body: body && JSON.stringify(body),
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${auth?.token}`}});
    const data = r.status === 204 ? null : await r.json();
    if (r.status === 401 && auth) save(null);
    if (!r.ok) throw new Error(data.error);
    return data;
  }
  const load = () => api(page === 'events' ? `/events/search?${query}` : '/bookings/me').then(setItems).catch(e => setMsg(e.message));
  useEffect(() => { if (auth) load(); }, [auth, page, query]);
  /** Runs a change, reports the outcome, then refreshes the list. */
  const act = async (path, method, body, done) => {
    try { await api(path, method, body); setMsg(done); setEdit(null); } catch (e) { setMsg(e.message); }
    load();
  };
  const go = p => { setItems([]); setPage(p); setMsg(''); };

  if (!auth) return (
    <form className="mx-auto flex max-w-sm flex-col gap-3 p-6 pt-20" onSubmit={async e => {
      const mode = e.nativeEvent.submitter.value, data = form(e);
      try { save(await api('/auth/' + mode, 'POST', data)); setMsg(''); } catch (x) { setMsg(x.message); }
    }}>
      <h1 className="text-4xl font-black">Gatepass</h1>
      <input className={box} name="email" type="email" placeholder="Email" required />
      <input className={box} name="password" type="password" placeholder="Password (8+ characters)" required />
      <button className={btn} value="login">Log in</button>
      <button className="underline" value="register">Create account</button>
      <p role="alert">{msg}</p>
    </form>);

  const isAdmin = auth.user.role === 'admin';
  return (
    <main className="mx-auto max-w-4xl p-4">
      <nav className="flex flex-wrap items-center gap-4 py-3">
        <h1 className="mr-auto text-2xl font-black">Gatepass</h1>
        <button onClick={() => go('events')}>Events</button>
        <button onClick={() => go('bookings')}>My Bookings</button>
        <button onClick={() => save(null)}>Log out</button>
      </nav>
      <p role="status" className="min-h-6 font-semibold">{msg}</p>

      {page === 'events' && <>
        <form className="grid grid-cols-2 gap-2 py-3 md:grid-cols-4" onSubmit={e => setQuery(new URLSearchParams(form(e)).toString())}>
          {['name','venue','category','from','to','minPrice','maxPrice'].map(k =>
            <input key={k} name={k} aria-label={k} placeholder={k} className={box}
              type={k === 'from' || k === 'to' ? 'date' : k.endsWith('Price') ? 'number' : 'text'} />)}
          <button className={btn}>Search</button>
        </form>
        {isAdmin && <form key={edit?.id ?? 'new'} className="mb-4 grid grid-cols-2 gap-2 border-y border-indigo-300 py-3 md:grid-cols-4" onSubmit={e => {
          const d = form(e);
          act(edit ? `/events/${edit.id}` : '/events', edit ? 'PUT' : 'POST',
            {...d, price: Number(d.price), seats: Number(d.seats), startsAt: new Date(d.startsAt).toISOString()}, 'Event saved');
        }}>
          {['code','name','venue','category','startsAt','price','seats'].map(k =>
            <input key={k} name={k} aria-label={k} placeholder={k} required className={box} step="any"
              type={k === 'startsAt' ? 'datetime-local' : k === 'price' || k === 'seats' ? 'number' : 'text'}
              defaultValue={k === 'startsAt' && edit ? new Date(new Date(edit[k]) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : edit?.[k]} />)}
          <button className={btn}>{edit ? 'Save changes' : 'Add event'}</button>
          {edit && <button type="button" onClick={() => setEdit(null)}>Discard changes</button>}
        </form>}
      </>}

      {!items.length && <p>{page === 'events' ? 'No upcoming events match.' : 'No bookings yet.'}</p>}
      <ul className="space-y-3">{items.map(x => {
        const over = new Date(x.startsAt) <= new Date();
        return (
          <li key={page + x.id} className="flex flex-wrap items-center gap-3 rounded-lg border-l-8 border-dashed border-indigo-700 bg-white p-4">
            <div className="mr-auto">
              <h2 className="text-lg font-bold">{x.name}</h2>
              <p>{x.venue}, {when(x.startsAt)}</p>
              <p>{page === 'events' ? `${x.category}, ₹${x.price}, ${x.seats} seats left` : `${x.tickets} tickets, ₹${x.total}, ${x.status}, booked ${when(x.bookedAt)}`}</p>
            </div>
            {page === 'events' ? <>
              <form className="flex gap-2" onSubmit={e => act(`/events/${x.id}/book`, 'POST', {tickets: Number(form(e).tickets)}, 'Tickets booked')}>
                <input className={box + ' w-20'} name="tickets" aria-label="Tickets" type="number" min="1" max={x.seats} defaultValue="1" />
                <button className={btn} disabled={!x.seats || over}>{x.seats ? 'Book' : 'Sold out'}</button>
              </form>
              {isAdmin && <>
                <button onClick={() => setEdit(x)}>Edit</button>
                <button onClick={() => { const n = prompt('Seats to add'); if (n) act(`/events/${x.id}/add-seats`, 'POST', {seats: Number(n)}, 'Seats added'); }}>Add seats</button>
                <button onClick={() => confirm(`Delete ${x.name}?`) && act(`/events/${x.id}`, 'DELETE', undefined, 'Event deleted')}>Delete</button>
              </>}
            </> : x.status === 'confirmed' && !over &&
              <button className={btn} onClick={() => act(`/bookings/${x.id}/cancel`, 'POST', undefined, 'Booking cancelled')}>Cancel</button>}
          </li>);
      })}</ul>
    </main>);
}
createRoot(document.getElementById('root')).render(<App />);
