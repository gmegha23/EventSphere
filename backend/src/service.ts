// Business rules and persistence, independent of HTTP.
import {DatabaseSync} from 'node:sqlite';
import {scryptSync, randomBytes, timingSafeEqual} from 'node:crypto';

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
const fail = (m: string, s = 400): never => { throw new AppError(m, s); };
const positiveInt = (n: unknown, label: string) =>
  Number.isSafeInteger(n) && (n as number) >= 1 ? (n as number) : fail(`${label} must be a whole number of at least 1`);
const FIELDS = ['code','name','venue','category','startsAt','price','seats'];

export function createService(file: string, clock = () => new Date()) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, hash TEXT, role TEXT);
  CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT, venue TEXT, category TEXT, startsAt TEXT, price REAL, seats INTEGER, deleted INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, userId INTEGER REFERENCES users(id), eventId INTEGER REFERENCES events(id), tickets INTEGER, total REAL, bookedAt TEXT, status TEXT);`);

  const one = (sql: string, ...p: any[]) => db.prepare(sql).get(...p) as any;
  const all = (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as any[];
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
  const atomic = <T>(work: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = work(); db.exec('COMMIT'); return r; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const started = (iso: string) => new Date(iso) <= clock();
  const getEvent = (id: number) => one('SELECT * FROM events WHERE id=? AND deleted=0', id) ?? fail('Event not found', 404);
  const getBooking = (id: number) => one('SELECT * FROM bookings WHERE id=?', id) ?? fail('Booking not found', 404);

  /** Validates a complete event and returns its column values in FIELDS order. */
  function values(e: any) {
    for (const k of ['code','name','venue','category'])
      if (typeof e[k] !== 'string' || !e[k].trim()) fail(`${k} is required`);
    if (isNaN(Date.parse(e.startsAt))) fail('startsAt must be a valid date');
    if (typeof e.price !== 'number' || !(e.price >= 0)) fail('price must be 0 or more');
    if (!Number.isSafeInteger(e.seats) || e.seats < 0) fail('seats must be 0 or more');
    return [e.code.trim(), e.name, e.venue, e.category, new Date(e.startsAt).toISOString(), e.price, e.seats];
  }
  const unique = (code: string, id = 0) => {
    if (one('SELECT 1 FROM events WHERE code=? AND id<>?', code, id)) fail('Event code already exists', 409);
  };

  return {
    getEvent,
    register(email: string, password: string, role = 'user') {
      if (!/^\S+@\S+$/.test(email ?? '') || typeof password !== 'string' || password.length < 8)
        fail('A valid email and a password of 8+ characters are required');
      if (one('SELECT 1 FROM users WHERE email=?', email)) fail('Email already registered', 409);
      const salt = randomBytes(16).toString('hex');
      const hash = `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
      const id = Number(run('INSERT INTO users(email,hash,role) VALUES(?,?,?)', email, hash, role).lastInsertRowid);
      return {id, email, role};
    },
    login(email: string, password: string) {
      const u = one('SELECT * FROM users WHERE email=?', String(email));
      const [salt, hash] = u?.hash.split(':') ?? [];
      if (!u || !timingSafeEqual(scryptSync(String(password), salt, 32), Buffer.from(hash, 'hex')))
        fail('Invalid email or password', 401);
      return {id: u.id as number, email: u.email as string, role: u.role as string};
    },
    addEvent(e: any) {
      const v = values(e); unique(v[0] as string);
      return getEvent(Number(run(`INSERT INTO events(${FIELDS}) VALUES(?,?,?,?,?,?,?)`, ...v).lastInsertRowid));
    },
    updateEvent(id: number, changes: any) {
      const v = values({...getEvent(id), ...changes}); unique(v[0] as string, id);
      run(`UPDATE events SET ${FIELDS.map(f => f + '=?')} WHERE id=?`, ...v, id);
      return getEvent(id);
    },
    /** Soft delete keeps booking history; active bookings are cancelled. */
    deleteEvent(id: number) {
      getEvent(id);
      atomic(() => {
        run("UPDATE bookings SET status='cancelled' WHERE eventId=? AND status='confirmed' AND ?", id, started(getEvent(id).startsAt) ? 0 : 1);
        run('UPDATE events SET deleted=1 WHERE id=?', id);
      });
    },
    /** Upcoming events matching every supplied filter. */
    search(q: any) {
      const day = (d: string) => String(d).slice(0, 10);
      const has = (a: string, b?: string) => !b || a.toLowerCase().includes(String(b).toLowerCase());
      return all('SELECT * FROM events WHERE deleted=0 ORDER BY startsAt').filter(e =>
        !started(e.startsAt) && has(e.name, q.name) && has(e.venue, q.venue) && has(e.category, q.category) &&
        (!q.from || day(e.startsAt) >= q.from) && (!q.to || day(e.startsAt) <= q.to) &&
        (!q.minPrice || e.price >= Number(q.minPrice)) && (!q.maxPrice || e.price <= Number(q.maxPrice)));
    },
    addSeats(id: number, seats: unknown) {
      getEvent(id);
      run('UPDATE events SET seats=seats+? WHERE id=?', positiveInt(seats, 'Seats'), id);
      return getEvent(id);
    },
    book(userId: number, eventId: number, tickets: unknown) {
      return atomic(() => {
        const e = getEvent(eventId), n = positiveInt(tickets, 'Tickets');
        if (started(e.startsAt)) fail('Event has already started');
        if (n > e.seats) fail('Tickets exceed seats available');
        run('UPDATE events SET seats=seats-? WHERE id=?', n, eventId);
        return getBooking(Number(run("INSERT INTO bookings(userId,eventId,tickets,total,bookedAt,status) VALUES(?,?,?,?,?,'confirmed')",
          userId, eventId, n, n * e.price, clock().toISOString()).lastInsertRowid));
      });
    },
    myBookings: (userId: number) => all('SELECT b.*, e.name, e.venue, e.startsAt FROM bookings b JOIN events e ON e.id=b.eventId WHERE userId=? ORDER BY b.id DESC', userId),
    cancel(userId: number, id: number) {
      return atomic(() => {
        const b = getBooking(id);
        if (b.userId !== userId) fail('You can only cancel your own booking', 403);
        if (b.status === 'cancelled') fail('Booking is already cancelled');
        if (started(one('SELECT startsAt FROM events WHERE id=?', b.eventId).startsAt)) fail('Event has already started');
        run("UPDATE bookings SET status='cancelled' WHERE id=?", id);
        run('UPDATE events SET seats=seats+? WHERE id=?', b.tickets, b.eventId);
        return getBooking(id);
      });
    },
  };
}
