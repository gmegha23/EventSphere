# EventSphere

EventSphere is an event management and ticket booking platform based on the Incubyte Event Ticket Booking assessment. The application uses MongoDB/Mongoose with three roles: CUSTOMER discovers published events, ORGANIZER manages owned drafts after admin approval, and ADMIN approves organizers and reviews/publishes events. The old SQLite service and regression tests remain for Incubyte compatibility, but SQLite no longer serves active event HTTP routes. Booking persistence is still deferred and its API returns 501; this phase does not implement booking checkout.

## Architecture

See [docs/architecture.md](docs/architecture.md). Backend models are in the models directory, auth and event services are in services, the MongoDB connection is in config, and transaction-safe inventory operations are in the inventory service.

## Requirements

- Node.js 22 or later and npm
- MongoDB Community Server (local) or a MongoDB Atlas cluster
- A replica set for multi-document event administration, organizer registration, and booking transactions (Atlas clusters provide this; local deployments must enable one)

## Install MongoDB locally

Install MongoDB Community Server for your operating system from [MongoDB Community Server downloads](https://www.mongodb.com/try/download/community). Start the MongoDB service and configure it as a replica set before using booking transactions. Add this to the MongoDB configuration file and restart the service:

```yaml
replication:
  replSetName: eventsphere-rs
```

Initialize the replica set once using `mongosh`:

```javascript
rs.initiate()
```

A single-node replica set is sufficient for local development and transaction testing. A standalone `mongod` can be used for connectivity and non-transactional model operations, but event creation, organizer registration, and inventory transactions require a replica set.

## MongoDB Atlas

Create an Atlas cluster, database user, and network access rule for the development machine. Copy the driver's connection string and set its database name to `eventsphere`, for example:

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster-host>/eventsphere?retryWrites=true&w=majority
```

Replace the placeholders locally. Never commit credentials. Atlas users must have access to the selected database, and the network rule must allow the connecting host.

## Backend setup

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Set `MONGODB_URI` in `backend/.env`. For a local replica set:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/eventsphere?replicaSet=eventsphere-rs
JWT_SECRET=replace_with_a_long_random_secret
PORT=3000
NODE_ENV=development
```

Use a cryptographically generated JWT secret of at least 32 characters. Set `FRONTEND_URL`/`CORS_ORIGINS` to the frontend origin. Password reset email requires `SMTP_HOST`, `SMTP_PORT`, and `SMTP_FROM` (plus credentials when required by the provider). Admins are created only by the protected seed command, using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the local environment.

Verify the live connection and indexes, then seed development categories:

```powershell
npm run db:check
npm run db:indexes
npm run db:seed
npm run db:admin
npm run dev
```

The admin seed command requires `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It promotes an existing account with that email in place, hashes the configured password with bcrypt, and never creates a duplicate. Re-running it for an existing ADMIN leaves that account unchanged. Run backend tests and compile with `npm test`, `npm run test:auth`, `npm run test:events`, and `npx tsc --noEmit`.

`db:indexes` creates and lists indexes for all 18 models. Indexes build automatically outside production; run the explicit index command during deployment. The local replica-set helper (`npm run db:replica:init`) is for a local `mongod` already started with `--replSet eventsphere-rs`; set `MONGODB_LOCAL_PORT` if it is not using port 27018.

## Model relationships and indexes

Models use MongoDB ObjectId references with Mongoose `ref` metadata. Users own organizer profiles, events, bookings, reviews, notifications, wishlists, waitlist entries, and audit actions. Events reference their organizer, category, venue, ticket types, seats, bookings, coupons, wishlists, reviews, and waitlist entries. Bookings reference the customer and event; booking items preserve ticket name, unit price, quantity, total price, and currency at purchase time. Payments, refunds, and check-ins reference bookings.

Unique indexes protect user email, event code, category name/slug, event seat labels, ticket names per event, booking references, one payment per booking, coupon codes per event, one wishlist/review/waitlist entry per user and event, one booking item per seat, and one check-in per booking. Compound indexes cover event discovery, inventory state, booking history, notifications, and audit lookups.

## Inventory transactions

`reserveTickets` conditionally decrements `availableCount` only when enough inventory remains, increments reservations, holds requested seats, creates the booking, and snapshots its ticket price inside one MongoDB transaction. Any failed condition throws and MongoDB aborts the transaction, restoring all document changes. `releasePendingBooking` changes booking state, restores counts, and releases held seats in one transaction. Atlas or a local replica set is mandatory; standalone MongoDB does not support these transactions.

## Tests and checks

```powershell
cd backend
npx tsc --noEmit
npm test
npm run test:auth
npm run test:events
```

Mongoose model/index and retained SQLite regression tests run in the default suite. Auth, event API, and inventory integration tests require `MONGODB_URI` pointing at a real MongoDB database; multi-document operations require a replica set. The auth/event Jest suites skip their live cases when no URI is configured; a skipped test is not a connection verification.

## Frontend

```powershell
cd frontend
npm install
npm run dev
npm test
npm run build
```

The frontend provides public event discovery, customer dashboard, organizer approval/dashboard/event/profile pages, admin organizer and event review, admin event management, login/registration, password reset, in-memory access-token handling, refresh cookies, and protected role dashboards. Auth APIs include register, organizer/register, login, refresh, logout, me, forgot-password, and reset-password under /api/auth. Refresh credentials are HttpOnly cookies; access tokens are kept in memory. Booking UI is an entry point only and does not submit orders or reserve inventory in this phase.

## Organizer and event review workflow

Public organizer registration creates an ORGANIZER user and a PENDING OrganizerProfile. Pending/rejected accounts cannot create events. Admins can list/search/filter organizer requests under Organizer Requests and approve or reject them with a reason. After approval, organizers create only DRAFT events, edit or delete only their own DRAFT/REJECTED events, and submit drafts for review. Submission sets PENDING_REVIEW. Admin review transitions to APPROVED or REJECTED (with reviewer and timestamp); approved events remain hidden until the administrator publishes them. Publication is tracked independently as PUBLISHED/UNPUBLISHED, and customer search/detail queries only return published events. Admin-only overrides remain available through Manage Events.

The backend enforces role, ownership, and status rules regardless of frontend visibility. Routes include `/api/admin/organizers`, `/api/admin/organizers/:id/approve|reject`, `/api/organizer/profile`, `/api/organizer/events` and `/api/organizer/events/:id/submit`, and `/api/admin/events/review` plus approve/reject/publish/unpublish actions. Organizer registration and multi-document event creation require a MongoDB replica set. Rejection reasons and responsible admin IDs/timestamps are stored with the organizer profile or event.

The event catalogue has been migrated from SQLite to MongoDB. Legacy SQLite service code and tests remain as regression coverage, but no active event HTTP endpoint calls it. Booking endpoints remain unavailable pending their later MongoDB migration. Existing SQLite tests continue to protect the Incubyte implementation.

## Environment variables

`backend/.env.example` and the root `.env.example` contain placeholders only. Keep real values in ignored `.env` files.

## Phase boundary

MongoDB auth, event management, and discovery are implemented. Booking checkout and reservation APIs remain deferred; the event detail Book Tickets button is disabled and no inventory is changed from the UI. Verify the database connection with the db:check command; it performs a real ping and reports failure when MongoDB is unreachable.

## AI usage

Codex assisted with the MongoDB/Mongoose architecture, authentication, event management, inventory transactions, and documentation. Keep only genuine conversation exports in `prompts/`; do not fabricate or summarize exports.
