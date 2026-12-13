# EventSphere MongoDB architecture and authentication

## Runtime and migration boundary

MongoDB Atlas or local MongoDB is the target database. Mongoose models define typed documents, validation, ObjectId references, timestamps, and indexes. `src/config/database.ts` owns the reusable connection lifecycle; services use model operations and explicit sessions for multi-document transactions.

The Express server connects to MongoDB before listening and mounts MongoDB-backed authentication and event APIs. Event create/update/delete/list/search/detail and capacity operations use Mongoose. The original SQLite service and regression tests are retained as Incubyte compatibility coverage, but active event HTTP routes no longer call SQLite. Booking routes explicitly return 501 until their later migration; this phase does not implement checkout or reserve seats.

## Authentication and authorization

Customer and organizer registration are public; public payloads are strict and cannot choose a role. Passwords are validated with Zod and stored as bcrypt hashes. Admin creation is restricted to `npm run db:admin`, which reads local `ADMIN_EMAIL`/`ADMIN_PASSWORD` configuration, promotes a matching existing account in place, hashes the configured password, and does not create duplicates.

Access tokens use HS256, issuer/audience checks, a short expiry, and a database-backed token version. The role is loaded from the MongoDB user record on every authenticated request, so a token-supplied role is never authoritative. Refresh tokens are random opaque values stored only as SHA-256 hashes in MongoDB and delivered through HttpOnly, SameSite cookies. Refresh rotates the token; logout and password reset revoke sessions. CSRF checks protect refresh/logout with a double-submit cookie/header and origin validation. Login and reset routes are rate limited. Password reset tokens are hashed, single-use, and expire; email delivery needs SMTP configuration.

Organizer signup creates an `OrganizerProfile` in `PENDING` state with the user in a MongoDB transaction. Administrator-only APIs list, search, and filter organizer requests, expose safe profile details, and approve or reject a pending request. Decisions store `reviewedBy`, an approval/rejection timestamp, and rejection reason. Login/refresh responses expose current organizer status and rejection reason without exposing authentication data. Protected organizer event creation uses both `requireRole("ORGANIZER")` and `requireApprovedOrganizer`.

The React frontend has login, customer registration, organizer registration, forgot/reset password pages, and role-protected dashboards. It stores access and CSRF tokens only in memory and relies on the HttpOnly refresh cookie; no auth token is persisted in local storage.

## Event management and discovery

`Event` stores a unique uppercase event code, descriptive fields, schedule, status, banner, category and venue ObjectId references, creator/organizer references, aggregate capacity and available/reserved/sold counters, featured state, and timestamps. `TicketType` stores current prices and inventory counters in integer minor currency units. `BookingItem` keeps immutable name/price/quantity/total snapshots, so current price changes do not rewrite purchase history.

Events retain a compatibility `status` field and also have explicit `approvalStatus` (`DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`) and `publicationStatus` (`UNPUBLISHED`, `PUBLISHED`). Review and publication are separate: organizer submission transitions DRAFT/REJECTED to PENDING_REVIEW; an administrator decision records reviewer and time; only approved events can be published. Admin can unpublish or use existing event management overrides. Public list/search/detail checks publication state, including when search terms are supplied. Organizer APIs scope every event query/update/delete to the authenticated `organizerId`; only drafts or rejected events can be edited/deleted, and incoming owner IDs/statuses are forced server-side.

Admin POST/PUT/DELETE and `admin=true` list/detail views require the existing JWT authentication middleware and a database-loaded ADMIN role. Public list/search exposes published upcoming events; public details can show published past or sold-out events. Zod validates request bodies and query parameters. Search covers event text and venue, with category, date, price, featured, sort, and pagination filters. Event creation, capacity changes, seat additions, and deletion run in MongoDB transactions. Unique event codes and discovery/category/venue/status/featured indexes support integrity and query paths.

Capacity cannot be reduced below reserved or sold ticket counts. Deletion rejects events with PENDING or CONFIRMED bookings. Adding seats increments Event and its standard TicketType counters atomically. The inventory helper adjusts aggregate Event counters in the same transaction as ticket holds and rejects past events. Historical booking item snapshots remain unchanged when current ticket pricing changes.

The React UI includes public home/discovery/details pages, customer navigation, an organizer pending/rejected state and approved dashboard with owned event forms/statuses, and protected admin organizer requests, event review, event table, create/edit form, publish toggle, add-seats dialog, and delete confirmation. The Book Tickets control is disabled; no mock checkout or inventory decrement is implemented in this phase.

## Collections and relationships

- `User` stores account identity and role. `OrganizerProfile.userId` references one user.
- `Event` references its organizer (`User`), category, and venue. `TicketType` and `Seat` reference the event; a seat also references its ticket type.
- `Booking` references a user and event. `BookingItem` references its booking, ticket type, and optional seat while copying `ticketName`, `unitPriceMinor`, `quantity`, `totalPriceMinor`, and currency. Historical charges never depend on the current ticket type price.
- `Payment`, `Refund`, and `CheckIn` reference a booking. `Coupon` references an event.
- `Wishlist`, `Review`, and `Waitlist` reference user and event. `Notification` references its user. `AuditLog.actorId` optionally references a user.

Relationships use MongoDB ObjectIds and Mongoose `ref` metadata. Referenced records are separate documents rather than embedded snapshots, except booking item price/name snapshots, which are intentionally immutable purchase history.

## Validation and indexes

Each model has a TypeScript interface, Mongoose required/range/enum validation, timestamps, and workload indexes. Unique indexes enforce identities and duplicate protection: email, category name/slug, event code, event/ticket name, event/seat label, booking reference, payment booking/provider identifiers, event/coupon code, user/event wishlist/review/waitlist pairs, seat assignment, and booking check-in. Compound indexes support event discovery, ticket availability, booking history, notification inboxes, and audit queries. `npm run db:indexes` calls `createIndexes()` then reads the live index catalog for all 18 models. Production connections disable automatic index creation; apply indexes explicitly during deployment.

## Inventory concurrency and transactions

Ticket types maintain `capacity`, `availableCount`, `reservedCount`, and `soldCount`; Event mirrors aggregate counters. Reservation uses conditional atomic updates matching `availableCount >= quantity` and event `availableSeats >= quantity`; it cannot decrement below zero and rejects past events. Seat reservations update only `AVAILABLE` seats matching the event and ticket type. The changed count must match the requested count or the operation throws.

Inventory changes, booking creation, seat holds, and booking item snapshots run within `session.withTransaction()`. Exceptions abort the transaction and roll back every write. Releasing a pending booking restores ticket counts and seats in a transaction. MongoDB transactions require a replica set; Atlas supports transactions, while local development must enable and initialize a replica set. A standalone server can connect but cannot execute this workflow.

## Connection lifecycle

`MONGODB_URI` supports `mongodb://` local and `mongodb+srv://` Atlas URLs. `connectDatabase()` connects once and returns the shared Mongoose connection; connection failures include an actionable configuration message, Mongoose reconnects after transient disconnections, and `disconnectDatabase()` supports orderly shutdown and scripts. `npm run db:check` sends a real MongoDB `ping` command.

## Development scripts

From `backend/`:

- `npm run db:check` / `npm run db:connect`: connect and ping the configured database.
- `npm run db:indexes`: create and verify model indexes.
- `npm run db:seed`: upsert development event categories.
- `npm run db:replica:init`: initialize the local test replica set on port 27018 by default.
- `npm test`: run Mongoose model tests, MongoDB integration tests when `MONGODB_URI` is set, and retained SQLite regression tests.
- `npm run test:auth`: run auth and event Jest/Supertest suites against MongoDB when `MONGODB_URI` is set.
- `npm run test:events`: run event API integration tests against MongoDB when `MONGODB_URI` is set.
- `npm run build` and `npm test` from `frontend/`: type-check/build the React app and run dashboard/auth UI tests.

See the repository README for MongoDB Community and Atlas setup instructions.

Authentication and event API endpoints and verification commands are documented in the repository README. Auth/event integration tests require a real MongoDB URI; no mock connection is used. If MongoDB is not available, live tests are skipped and connection success remains unverified.
