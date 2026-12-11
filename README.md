# Gatepass: Event Ticket Booking System
Node.js/TypeScript, Express, SQLite, JWT, React, Tailwind.

## Run (Node 22.13+)
Backend:

    cd backend && npm install
    JWT_SECRET=change-me ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=choose-one npm start

Frontend (second terminal):

    cd frontend && npm install && npm run dev

Open http://localhost:5173. On Windows PowerShell, set each variable with `$env:NAME="value"` first.

## Tests
`cd backend && npm test`. Results are in `test-report.txt` (service layer only; HTTP routes and UI have no automated tests).

## Design notes
Deleting an event hides it, keeps booking history and cancels bookings for events not yet started.

## Screenshots
_To add after running the app._

## My AI Usage
- Tool: Claude (claude.ai).
- Use: Claude generated the tests, backend, frontend and this README from the assessment PDF. Tests for the service were run failing before the implementation was written.
- My reflection: _write this yourself._
