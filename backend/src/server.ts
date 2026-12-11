// HTTP layer: authentication and routing only.
import express, {Request, Response, NextFunction} from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import {createService, AppError} from './service.ts';

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('Set JWT_SECRET');
const s = createService(process.env.DB_FILE ?? 'tickets.db');
const {ADMIN_EMAIL, ADMIN_PASSWORD} = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) try { s.register(ADMIN_EMAIL, ADMIN_PASSWORD, 'admin'); } catch (e) { console.log((e as Error).message); }

const app = express();
app.use(cors(), express.json());
const session = (u: {id: number; role: string; email: string}) => ({user: u, token: jwt.sign(u, secret, {expiresIn: '8h'})});
app.post('/api/auth/register', (q, r) => { r.status(201).json(session(s.register(q.body?.email, q.body?.password))); });
app.post('/api/auth/login', (q, r) => { r.json(session(s.login(q.body?.email, q.body?.password))); });

app.use('/api', (q: any, _r, next) => {
  try { q.user = jwt.verify(q.headers.authorization?.split(' ')[1] ?? '', secret); next(); }
  catch { next(new AppError('Please log in', 401)); }
});
const admin = (q: any, _r: Response, next: NextFunction) => next(q.user.role === 'admin' ? undefined : new AppError('Admins only', 403));
const id = (q: Request) => Number(q.params.id);

app.get(['/api/events', '/api/events/search'], (q, r) => { r.json(s.search(q.query)); });
app.post('/api/events', admin, (q, r) => { r.status(201).json(s.addEvent(q.body ?? {})); });
app.put('/api/events/:id', admin, (q, r) => { r.json(s.updateEvent(id(q), q.body ?? {})); });
app.delete('/api/events/:id', admin, (q, r) => { s.deleteEvent(id(q)); r.status(204).end(); });
app.post('/api/events/:id/add-seats', admin, (q, r) => { r.json(s.addSeats(id(q), q.body?.seats)); });
app.post('/api/events/:id/book', (q: any, r) => { r.status(201).json(s.book(q.user.id, id(q), q.body?.tickets)); });
app.get('/api/bookings/me', (q: any, r) => { r.json(s.myBookings(q.user.id)); });
app.post('/api/bookings/:id/cancel', (q: any, r) => { r.json(s.cancel(q.user.id, id(q))); });

app.use((e: any, _q: Request, r: Response, _n: NextFunction) => {
  r.status(e.status ?? 500).json({error: e.status ? e.message : 'Server error'});
});
app.listen(3000, () => console.log('API on http://localhost:3000'));
