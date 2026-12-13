import "dotenv/config";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { BookingModel } from "../src/models/Booking.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";
import { EventModel } from "../src/models/Event.ts";
import { SeatModel } from "../src/models/Seat.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { OrganizerProfileModel } from "../src/models/OrganizerProfile.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI);
  uri.pathname = "/eventsphere_admin_authorization_tests";
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `events-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
let adminId: mongoose.Types.ObjectId;
let organizerId: mongoose.Types.ObjectId;
let customerToken: string;
let organizerToken: string;
let adminToken: string;
let categoryId: mongoose.Types.ObjectId;

const future = (days: number) => new Date(Date.now() + days * 86_400_000);
const eventPayload = (overrides: Record<string, unknown> = {}) => {
  const startsAt = future(10);
  return {
    code: `${prefix}MAIN`, title: "Mongo Event", description: "Event description",
    bannerUrl: "https://example.test/banner.jpg", categoryId: categoryId.toString(),
    venue: { name: `${prefix}Arts Hall`, address: "10 Main Street", city: "Bengaluru", country: "India", timezone: "Asia/Kolkata" },
    startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    ticketPrice: 125.5, totalSeats: 25, status: "APPROVED", ...overrides,
  };
};

(enabled ? describe : describe.skip)("MongoDB event management API", () => {
  beforeAll(async () => {
    if (isolatedMongoUri) process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const admin = await UserModel.create({ email: `${prefix}admin@example.test`, name: "Admin", passwordHash: "test-only-hash", role: "ADMIN" });
    const customer = await UserModel.create({ email: `${prefix}customer@example.test`, name: "Customer", passwordHash: "test-only-hash", role: "CUSTOMER" });
    const organizer = await UserModel.create({ email: `${prefix}organizer@example.test`, name: "Organizer", passwordHash: "test-only-hash", role: "ORGANIZER" });
    adminId = admin._id;
    organizerId = organizer._id;
    adminToken = signAccessToken(admin);
    customerToken = signAccessToken(customer);
    organizerToken = signAccessToken(organizer);
    const category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music` });
    categoryId = category._id;
  });

  afterAll(async () => {
    const events = await EventModel.find({ code: new RegExp(`^${prefix}`, "i") }).select("_id");
    const eventIds = events.map((event) => event._id);
    const bookings = await BookingModel.find({ eventId: { $in: eventIds } }).select("_id");
    await BookingItemModel.deleteMany({ bookingId: { $in: bookings.map((booking) => booking._id) } });
    await BookingModel.deleteMany({ _id: { $in: bookings.map((booking) => booking._id) } });
    await SeatModel.deleteMany({ eventId: { $in: eventIds } });
    await TicketTypeModel.deleteMany({ eventId: { $in: eventIds } });
    await EventModel.deleteMany({ _id: { $in: eventIds } });
    await VenueModel.deleteMany({ name: `${prefix}Arts Hall` });
    await EventCategoryModel.deleteMany({ slug: new RegExp(`^${prefix}`) });
    await OrganizerProfileModel.deleteMany({ displayName: new RegExp(`^${prefix}`) });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  test("requires ADMIN for event management; customers and organizers cannot create events", async () => {
    const payload = eventPayload({ code: `${prefix}RBAC` });
    expect((await request(app).post("/api/events").send(payload)).status).toBe(401);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${customerToken}`).send(payload)).status).toBe(403);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${organizerToken}`).send(payload)).status).toBe(403);
    expect(await EventModel.exists({ code: payload.code })).toBeNull();
  });

  test("enforces Admin authorization for every Admin operation and rejects invalid workflow transitions", async () => {
    const approvalOrganizer = await UserModel.create({ email: `${prefix}approval-organizer@example.test`, name: "Approval Organizer", passwordHash: "test-only-hash", role: "ORGANIZER" });
    const approvalOrganizerToken = signAccessToken(approvalOrganizer);
    const pendingProfile = await OrganizerProfileModel.create({ userId: approvalOrganizer._id, displayName: `${prefix}AuthzPending`, organizationName: `${prefix}AuthzPending`, status: "PENDING" });
    const rejectionOrganizer = await UserModel.create({ email: `${prefix}rejection-organizer@example.test`, name: "Rejection Organizer", passwordHash: "test-only-hash", role: "ORGANIZER" });
    const rejectedProfile = await OrganizerProfileModel.create({ userId: rejectionOrganizer._id, displayName: `${prefix}AuthzReject`, organizationName: `${prefix}AuthzReject`, status: "PENDING" });

    const approvedEventResponse = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}AUTHZPUB`, title: "Authorization Published Event", status: "APPROVED" }));
    if (approvedEventResponse.status !== 201) throw new Error(`Admin event fixture failed: ${JSON.stringify(approvedEventResponse.body)}`);
    const publishedEventId = approvedEventResponse.body.data.id as string;
    const draftResponse = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}AUTHZDRA`, title: "Authorization Draft Event", status: "DRAFT" }));
    expect(draftResponse.status).toBe(201);
    const draftEventId = draftResponse.body.data.id as string;

    expect((await request(app).patch(`/api/admin/organizers/${pendingProfile.id}/approve`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    const submitted = await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${approvalOrganizerToken}`).send(eventPayload({ code: `${prefix}AUTHZSUB`, title: "Authorization Submitted Event" }));
    expect(submitted.status).toBe(201);
    const pendingEventId = submitted.body.data.id as string;
    expect((await request(app).post(`/api/organizer/events/${pendingEventId}/submit`).set("Authorization", `Bearer ${approvalOrganizerToken}`)).status).toBe(200);
    const rejectedSubmission = await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${approvalOrganizerToken}`).send(eventPayload({ code: `${prefix}AUTHZREJ`, title: "Authorization Rejected Event" }));
    expect(rejectedSubmission.status).toBe(201);
    const rejectedEventId = rejectedSubmission.body.data.id as string;
    expect((await request(app).post(`/api/organizer/events/${rejectedEventId}/submit`).set("Authorization", `Bearer ${approvalOrganizerToken}`)).status).toBe(200);

    const adminRequests = [
      { method: "get", path: "/api/events?admin=true" },
      { method: "get", path: "/api/events/search?admin=true" },
      { method: "get", path: `/api/events/${draftEventId}?admin=true` },
      { method: "get", path: "/api/admin/organizers" },
      { method: "get", path: `/api/admin/organizers/${pendingProfile.id}` },
      { method: "patch", path: `/api/admin/organizers/${pendingProfile.id}/approve` },
      { method: "patch", path: `/api/admin/organizers/${rejectedProfile.id}/reject`, body: { reason: "Authorization test rejection" } },
      { method: "get", path: "/api/admin/events/review" },
      { method: "patch", path: `/api/admin/events/${pendingEventId}/approve` },
      { method: "patch", path: `/api/admin/events/${rejectedEventId}/reject`, body: { reason: "Authorization test event rejection" } },
      { method: "patch", path: `/api/admin/events/${publishedEventId}/publish` },
      { method: "patch", path: `/api/admin/events/${publishedEventId}/unpublish` },
      { method: "post", path: "/api/events", body: eventPayload({ code: `${prefix}AUTHZDENY` }) },
      { method: "put", path: `/api/events/${draftEventId}`, body: { title: "Denied update" } },
      { method: "delete", path: `/api/events/${draftEventId}` },
      { method: "post", path: `/api/events/${draftEventId}/add-seats`, body: { quantity: 1 } },
    ] as const;
    const issue = (item: typeof adminRequests[number], token?: string) => {
      let call = request(app)[item.method](item.path);
      if (token) call = call.set("Authorization", `Bearer ${token}`);
      if ("body" in item) call = call.send(item.body);
      return call;
    };

    const expiredToken = jwt.sign({ ver: 0 }, process.env.JWT_SECRET!, { algorithm: "HS256", subject: adminId.toString(), issuer: "eventsphere-api", audience: "eventsphere-client", expiresIn: "-1s" });
    for (const item of adminRequests) {
      expect((await issue(item)).status).toBe(401);
      expect((await issue(item, "not-a-valid-access-token")).status).toBe(401);
      expect((await issue(item, expiredToken)).status).toBe(401);
      expect((await issue(item, customerToken)).status).toBe(403);
      expect((await issue(item, organizerToken)).status).toBe(403);
    }

    expect((await request(app).patch(`/api/admin/organizers/${rejectedProfile.id}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Authorization test rejection" })).status).toBe(200);
    expect((await request(app).get("/api/admin/organizers").set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/admin/organizers/${rejectedProfile.id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get("/api/admin/events/review").set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).patch(`/api/admin/events/${pendingEventId}/approve`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).patch(`/api/admin/events/${rejectedEventId}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Authorization test event rejection" })).status).toBe(200);
    expect((await request(app).patch(`/api/admin/events/${publishedEventId}/unpublish`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).patch(`/api/admin/events/${publishedEventId}/publish`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get("/api/events").query({ admin: "true" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/events/${draftEventId}`).query({ admin: "true" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).put(`/api/events/${draftEventId}`).set("Authorization", `Bearer ${adminToken}`).send({ title: "Updated authorization draft" })).status).toBe(200);
    expect((await request(app).post(`/api/events/${draftEventId}/add-seats`).set("Authorization", `Bearer ${adminToken}`).send({ quantity: 2 })).status).toBe(200);
    const deletable = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}AUTHZDEL`, status: "DRAFT" }));
    expect(deletable.status).toBe(201);
    expect((await request(app).delete(`/api/events/${deletable.body.data.id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);

    expect((await request(app).patch(`/api/admin/organizers/${pendingProfile.id}/approve`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    expect((await request(app).patch(`/api/admin/organizers/${rejectedProfile.id}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Repeated decision" })).status).toBe(409);
    expect((await request(app).patch(`/api/admin/events/${pendingEventId}/approve`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    expect((await request(app).patch(`/api/admin/events/${rejectedEventId}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Repeated decision" })).status).toBe(409);
    expect((await request(app).patch(`/api/admin/events/${draftEventId}/publish`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
  }, 60000);

  test("enforces the organizer approval and event review workflow through publication", async () => {
    const profile = await OrganizerProfileModel.create({ userId: organizerId, displayName: `${prefix}PendingOrg`, organizationName: `${prefix}PendingOrg`, status: "PENDING" });
    expect((await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${organizerToken}`).send(eventPayload({ code: `${prefix}PENDINGORG` }))).status).toBe(403);
    expect((await request(app).get("/api/admin/organizers").set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
    expect((await request(app).patch(`/api/admin/organizers/${profile.id}/reject`).set("Authorization", `Bearer ${customerToken}`).send({ reason: "Not an admin" })).status).toBe(403);
    const approved = await request(app).patch(`/api/admin/organizers/${profile.id}/approve`).set("Authorization", `Bearer ${adminToken}`);
    expect(approved.status).toBe(200);
    const owner = await OrganizerProfileModel.findOne({ displayName: `${prefix}PendingOrg` });
    expect(owner?.status).toBe("APPROVED");
    const body = eventPayload({ code: `${prefix}WORKFLOW`, title: `${prefix} Workflow Event`, status: "PUBLISHED" });
    const created = await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${organizerToken}`).send(body);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: "DRAFT", approvalStatus: "DRAFT", publicationStatus: "UNPUBLISHED" });
    const eventId = created.body.data.id;
    const publicWorkflowSearch = () => request(app).get("/api/events/search").query({ q: `${prefix} Workflow Event` });
    expect((await publicWorkflowSearch()).body.data).toHaveLength(0);
    expect((await request(app).put(`/api/organizer/events/${eventId}`).set("Authorization", `Bearer ${organizerToken}`).send({ status: "PUBLISHED" })).status).toBe(400);
    expect((await request(app).get(`/api/events/${eventId}`)).status).toBe(404);
    expect((await request(app).post(`/api/organizer/events/${eventId}/submit`).set("Authorization", `Bearer ${organizerToken}`)).body.data.status).toBe("PENDING_REVIEW");
    expect((await publicWorkflowSearch()).body.data).toHaveLength(0);
    expect((await request(app).get("/api/admin/events/review").set("Authorization", `Bearer ${adminToken}`)).body.data.some((event: { id: string }) => event.id === eventId)).toBe(true);
    expect((await request(app).patch(`/api/admin/events/${eventId}/approve`).set("Authorization", `Bearer ${adminToken}`)).body.data.status).toBe("APPROVED");
    expect((await request(app).get(`/api/events/${eventId}`)).status).toBe(404);
    expect((await publicWorkflowSearch()).body.data).toHaveLength(0);
    expect((await request(app).patch(`/api/admin/events/${eventId}/publish`).set("Authorization", `Bearer ${adminToken}`)).body.data.publicationStatus).toBe("PUBLISHED");
    expect((await request(app).get(`/api/events/${eventId}`)).status).toBe(200);
    expect((await publicWorkflowSearch()).body.data.map((event: { id: string }) => event.id)).toContain(eventId);
    expect((await request(app).patch(`/api/admin/events/${eventId}/unpublish`).set("Authorization", `Bearer ${adminToken}`)).body.data.publicationStatus).toBe("UNPUBLISHED");
    expect((await publicWorkflowSearch()).body.data.some((event: { id: string }) => event.id === eventId)).toBe(false);
    expect((await request(app).get(`/api/organizer/events/${eventId}`).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(200);

    const rejectedProfile = await OrganizerProfileModel.create({ userId: adminId, displayName: `${prefix}RejectedOrg`, organizationName: `${prefix}RejectedOrg`, status: "PENDING" });
    const rejected = await request(app).patch(`/api/admin/organizers/${rejectedProfile.id}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Please provide organization details" });
    expect(rejected.body.data).toMatchObject({ status: "REJECTED", rejectionReason: "Please provide organization details" });

    const rejectedEvent = await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${organizerToken}`).send(eventPayload({ code: `${prefix}FIXME`, title: `${prefix} Rejected Event`, status: "DRAFT" }));
    const rejectedEventId = rejectedEvent.body.data.id;
    await request(app).post(`/api/organizer/events/${rejectedEventId}/submit`).set("Authorization", `Bearer ${organizerToken}`);
    const rejectedDecision = await request(app).patch(`/api/admin/events/${rejectedEventId}/reject`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "Add more event details" });
    expect(rejectedDecision.body.data).toMatchObject({ status: "REJECTED", rejectionReason: "Add more event details" });
    expect((await request(app).get("/api/events/search").query({ q: `${prefix} Rejected Event` })).body.data).toHaveLength(0);
    expect((await request(app).put(`/api/organizer/events/${rejectedEventId}`).set("Authorization", `Bearer ${organizerToken}`).send({ title: "Corrected event details" })).status).toBe(200);
    expect((await request(app).post(`/api/organizer/events/${rejectedEventId}/submit`).set("Authorization", `Bearer ${organizerToken}`)).body.data.status).toBe("PENDING_REVIEW");

    const other = await UserModel.create({ email: `${prefix}other-organizer@example.test`, name: "Other Organizer", passwordHash: "test-only-hash", role: "ORGANIZER" });
    await OrganizerProfileModel.create({ userId: other._id, displayName: `${prefix}OtherOrg`, status: "APPROVED" });
    const otherToken = signAccessToken(other);
    expect((await request(app).get(`/api/organizer/events/${eventId}`).set("Authorization", `Bearer ${otherToken}`)).status).toBe(404);
  }, 30000);

  test("admin creates a Mongo event and its venue and ticket inventory", async () => {
    const payload = eventPayload();
    const response = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(payload);
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ code: String(payload.code).toUpperCase(), title: payload.title, status: "APPROVED", capacity: 25, availableSeats: 25, ticketPriceMinor: 12550, createdBy: adminId.toString() });
    expect(response.body.data.venue.city).toBe("Bengaluru");
    expect(await TicketTypeModel.exists({ eventId: response.body.data.id, priceMinor: 12550, capacity: 25, availableCount: 25 })).toBeTruthy();
  });

  test("rejects duplicate codes, invalid dates, negative prices, and invalid seat counts", async () => {
    const payload = eventPayload({ code: `${prefix}INVALIDS` });
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(payload)).status).toBe(201);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(payload)).status).toBe(409);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}BADDATE`, startsAt: "not-a-date" }))).status).toBe(400);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}BADRANGE`, endsAt: new Date(Date.now() + 60_000).toISOString() }))).status).toBe(400);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}BADPRICE`, ticketPrice: -1 }))).status).toBe(400);
    expect((await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}BADSEATS`, totalSeats: 0 }))).status).toBe(400);
  });

  test("updates event fields without changing historical booking items and rejects capacity below reservations", async () => {
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}UPDATE` }));
    const eventId = created.body.data.id;
    const type = await TicketTypeModel.findOne({ eventId });
    await TicketTypeModel.updateOne({ _id: type!._id }, { $set: { reservedCount: 3, availableCount: 22 } });
    await EventModel.updateOne({ _id: eventId }, { $set: { reservedSeats: 3, availableSeats: 22 } });
    const booking = await BookingModel.create({ reference: `${prefix}HISTORY`, userId: adminId, eventId, status: "PENDING", subtotalMinor: 37650, discountMinor: 0, taxMinor: 0, totalMinor: 37650, currency: "INR" });
    await BookingItemModel.create({ bookingId: booking._id, ticketTypeId: type!._id, ticketName: "General Admission", unitPriceMinor: 12550, quantity: 3, totalPriceMinor: 37650, currency: "INR" });
    const updated = await request(app).put(`/api/events/${eventId}`).set("Authorization", `Bearer ${adminToken}`).send({ title: "Updated Mongo Event", ticketPrice: 200, totalSeats: 30 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.title).toBe("Updated Mongo Event");
    expect(updated.body.data.availableSeats).toBe(27);
    const belowReserved = await request(app).put(`/api/events/${eventId}`).set("Authorization", `Bearer ${adminToken}`).send({ totalSeats: 2 });
    expect(belowReserved.status).toBe(409);
    expect((await TicketTypeModel.findById(type!._id))?.priceMinor).toBe(20000);
    const historicalItem = await BookingItemModel.findOne({ bookingId: booking._id });
    expect(historicalItem).toMatchObject({ ticketName: "General Admission", unitPriceMinor: 12550, quantity: 3, totalPriceMinor: 37650 });
  });

  test("supports category/date/price search, sorting, pagination and details for past/sold-out events", async () => {
    const current = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}SEARCH`, title: "Searchable Concert", ticketPrice: 50 }));
    const second = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}SEARCH2`, title: "Searchable Festival", ticketPrice: 60 }));
    const past = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}PAST`, title: "Past Concert", startsAt: new Date(Date.now() - 3_600_000).toISOString(), endsAt: new Date(Date.now() - 1_800_000).toISOString(), totalSeats: 1 }));
    await TicketTypeModel.updateOne({ eventId: current.body.data.id }, { $set: { availableCount: 0 } });
    await EventModel.updateOne({ _id: current.body.data.id }, { $set: { availableSeats: 0 } });
    const result = await request(app).get("/api/events/search").query({ q: "Search", city: "Bengaluru", categoryId: categoryId.toString(), minPrice: 40, maxPrice: 60, from: future(1).toISOString(), page: 1, limit: 1, sort: "price-asc" });
    expect(result.status).toBe(200);
    expect(result.body.data).toHaveLength(1);
    expect(result.body.data[0].ticketPrice).toBe(50);
    expect(result.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, pages: 2 });
    const nextPage = await request(app).get("/api/events/search").query({ q: "Search", city: "Bengaluru", categoryId: categoryId.toString(), minPrice: 40, maxPrice: 60, from: future(1).toISOString(), page: 2, limit: 1, sort: "price-asc" });
    expect(nextPage.body.data[0].id).toBe(second.body.data.id);
    expect((await request(app).get("/api/events/search").query({ q: "Search", city: "Chennai" })).body.data).toHaveLength(0);
    expect((await request(app).get(`/api/events/${current.body.data.id}`)).body.data).toMatchObject({ availableSeats: 0, isSoldOut: true });
    expect((await request(app).get(`/api/events/${past.body.data.id}`)).body.data.isPast).toBe(true);
  });

  test("adds inventory atomically, prevents reducing below active bookings, and prevents deleting booked events", async () => {
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}CAPACITY` }));
    const eventId = new mongoose.Types.ObjectId(created.body.data.id);
    const type = await TicketTypeModel.findOne({ eventId });
    const more = await request(app).post(`/api/events/${eventId}/add-seats`).set("Authorization", `Bearer ${adminToken}`).send({ quantity: 5 });
    expect(more.status).toBe(200);
    expect(more.body.data).toMatchObject({ capacity: 30, availableSeats: 30 });
    await BookingModel.create({ reference: `${prefix}BOOKING`, userId: adminId, eventId, status: "CONFIRMED", subtotalMinor: 100, discountMinor: 0, taxMinor: 0, totalMinor: 100, currency: "INR" });
    await TicketTypeModel.updateOne({ _id: type!._id }, { $set: { soldCount: 2, availableCount: 28 } });
    await EventModel.updateOne({ _id: eventId }, { $set: { soldSeats: 2, availableSeats: 28 } });
    expect((await request(app).put(`/api/events/${eventId}`).set("Authorization", `Bearer ${adminToken}`).send({ totalSeats: 1 })).status).toBe(409);
    expect((await request(app).delete(`/api/events/${eventId}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
  });

  test("event APIs return a consistent paginated response and deny non-admin updates", async () => {
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}GUARD` }));
    expect((await request(app).get("/api/events").query({ admin: "true" }).set("Authorization", `Bearer ${adminToken}`)).body.pagination).toBeDefined();
    expect((await request(app).get("/api/events").query({ admin: "true" }).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
    expect((await request(app).put(`/api/events/${created.body.data.id}`).set("Authorization", `Bearer ${customerToken}`).send({ title: "Nope" })).status).toBe(403);
    expect((await request(app).delete(`/api/events/${created.body.data.id}`).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    expect((await request(app).get(`/api/events/${created.body.data.id}`)).body.data.title).toBe("Mongo Event");
  });

  test("deletes an event and its ticket inventory when it has no active bookings", async () => {
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload({ code: `${prefix}DELETE` }));
    const eventId = created.body.data.id;
    expect((await request(app).delete(`/api/events/${eventId}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect(await EventModel.findById(eventId)).toBeNull();
    expect(await TicketTypeModel.exists({ eventId })).toBeNull();
  });
});
