import "dotenv/config";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { AuditLogModel } from "../src/models/AuditLog.ts";
import { BookingModel } from "../src/models/Booking.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";
import { EventModel } from "../src/models/Event.ts";
import { SeatModel } from "../src/models/Seat.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { hashPassword } from "../src/utils/password.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI);
  uri.pathname = "/eventsphere_customer_management_tests";
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `customer-admin-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const customerPassword = "Customer-Test-Password-482!";
let adminId: mongoose.Types.ObjectId;
let customerId: mongoose.Types.ObjectId;
let otherCustomerId: mongoose.Types.ObjectId;
let organizerId: mongoose.Types.ObjectId;
let adminToken = "";
let customerToken = "";
let organizerToken = "";
let categoryId: mongoose.Types.ObjectId;
let eventId: string;
let bookingReference: string;

const future = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);
const eventPayload = () => {
  const startsAt = future(72);
  return {
    code: `CM${new mongoose.Types.ObjectId().toString().slice(-10)}`,
    title: "Customer Management Test Event", description: "Isolated integration fixture",
    categoryId: categoryId.toString(),
    venue: { name: `${prefix}Hall`, address: "10 Test Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
    startsAt: startsAt.toISOString(), endsAt: future(74).toISOString(), ticketPrice: 100, totalSeats: 20, status: "APPROVED",
  };
};

(enabled ? describe : describe.skip)("Admin customer management API", () => {
  beforeAll(async () => {
    if (isolatedMongoUri) process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const passwordHash = await hashPassword(customerPassword);
    const [admin, customer, otherCustomer, organizer] = await UserModel.create([
      { email: `${prefix}admin@example.test`, name: "Customer Admin", passwordHash, role: "ADMIN" },
      { email: `${prefix}maya@example.test`, name: `${prefix}Maya Customer`, passwordHash, role: "CUSTOMER" },
      { email: `${prefix}rohan@example.test`, name: `${prefix}Rohan Customer`, passwordHash, role: "CUSTOMER" },
      { email: `${prefix}host@example.test`, name: `${prefix}Not A Customer`, passwordHash, role: "ORGANIZER" },
    ]);
    adminId = admin._id; customerId = customer._id; otherCustomerId = otherCustomer._id; organizerId = organizer._id;
    adminToken = signAccessToken(admin); customerToken = signAccessToken(customer); organizerToken = signAccessToken(organizer);
    const category = await EventCategoryModel.create({ name: `${prefix}Live Music`, slug: `${prefix}live-music`, active: true });
    categoryId = category._id;
    const created = await request(app).post("/api/events").set("Authorization", `Bearer ${adminToken}`).send(eventPayload());
    if (created.status !== 201) throw new Error(`Could not create customer management fixture event: ${JSON.stringify(created.body)}`);
    eventId = created.body.data.id;
    const login = await request(app).post("/api/auth/login").send({ email: `${prefix}maya@example.test`, password: customerPassword });
    if (login.status !== 200) throw new Error(`Could not log in customer fixture: ${JSON.stringify(login.body)}`);
    customerToken = login.body.accessToken;
    const booking = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId, ticketQuantity: 2 });
    if (booking.status !== 201) throw new Error(`Could not create customer booking fixture: ${JSON.stringify(booking.body)}`);
    bookingReference = booking.body.data.reference;
  }, 60000);

  afterAll(async () => {
    const users = await UserModel.find({ email: new RegExp(`^${prefix}`, "i") }).select("_id").lean();
    const ids = users.map((user) => user._id);
    const events = await EventModel.find({ code: /^CM/i, title: "Customer Management Test Event" }).select("_id").lean();
    const eventIds = events.map((event) => event._id);
    const bookings = await BookingModel.find({ $or: [{ userId: { $in: ids } }, { eventId: { $in: eventIds } }] }).select("_id").lean();
    const bookingIds = bookings.map((booking) => booking._id);
    await AuditLogModel.deleteMany({ entityId: { $in: ids.map((id) => id.toString()) } });
    await BookingItemModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingModel.deleteMany({ _id: { $in: bookingIds } });
    await SeatModel.deleteMany({ eventId: { $in: eventIds } });
    await TicketTypeModel.deleteMany({ eventId: { $in: eventIds } });
    await EventModel.deleteMany({ _id: { $in: eventIds } });
    await VenueModel.deleteMany({ name: `${prefix}Hall` });
    await EventCategoryModel.deleteMany({ slug: `${prefix}live-music` });
    await UserModel.deleteMany({ _id: { $in: ids } });
    await disconnectDatabase();
  });

  test("lists only customers with search, status filtering, pagination, and validation", async () => {
    const page = await request(app).get("/api/admin/customers").query({ q: prefix, page: 1, limit: 1 }).set("Authorization", `Bearer ${adminToken}`);
    expect(page.status).toBe(200);
    expect(page.body).toMatchObject({ pagination: { page: 1, limit: 1, total: 2, pages: 2 } });
    expect(page.body.data).toHaveLength(1);
    expect(page.body.data[0]).toMatchObject({ accountStatus: "ACTIVE", isBlocked: false });
    expect([customerId.toString(), otherCustomerId.toString()]).toContain(page.body.data[0].id);
    expect(JSON.stringify(page.body)).not.toContain(`${prefix}Not A Customer`);

    const searchByName = await request(app).get("/api/admin/customers").query({ q: `${prefix}Maya Customer` }).set("Authorization", `Bearer ${adminToken}`);
    expect(searchByName.body.data.map((customer: { id: string }) => customer.id)).toEqual([customerId.toString()]);
    const searchByEmail = await request(app).get("/api/admin/customers").query({ q: `${prefix}rohan@example.test` }).set("Authorization", `Bearer ${adminToken}`);
    expect(searchByEmail.body.data.map((customer: { id: string }) => customer.id)).toEqual([otherCustomerId.toString()]);
    expect((await request(app).get("/api/admin/customers").query({ status: "ADMIN" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get("/api/admin/customers").query({ limit: 0 }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
  });

  test("returns safe customer details and booking history with booking summaries", async () => {
    const response = await request(app).get(`/api/admin/customers/${customerId}`).query({ page: 1, limit: 10 }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      customer: { id: customerId.toString(), name: `${prefix}Maya Customer`, accountStatus: "ACTIVE", totalBookings: 1 },
      bookingSummary: { totalBookings: 1, confirmedBookings: 1, cancelledBookings: 0 },
      bookingHistory: [{ reference: bookingReference, status: "CONFIRMED", ticketQuantity: 2, event: { title: "Customer Management Test Event" } }],
    });
    const serialized = JSON.stringify(response.body);
    for (const sensitiveField of ["passwordHash", "refreshTokenHash", "refreshTokenExpiresAt", "resetPasswordTokenHash", "tokenVersion"]) expect(serialized).not.toContain(sensitiveField);
    expect((await request(app).get(`/api/admin/customers/${organizerId}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/admin/customers/${adminId}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).get("/api/admin/customers/not-an-id").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
  });

  test("requires an Admin session for all customer management endpoints", async () => {
    const targets = [
      ["get", "/api/admin/customers"], ["get", `/api/admin/customers/${customerId}`],
      ["post", `/api/admin/customers/${customerId}/suspend`], ["post", `/api/admin/customers/${customerId}/reactivate`],
    ] as const;
    for (const [method, path] of targets) {
      expect((await request(app)[method](path)).status).toBe(401);
      expect((await request(app)[method](path).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
      expect((await request(app)[method](path).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    }
  });

  test("suspends and reactivates a customer, revokes sessions, audits actions, and preserves booking history", async () => {
    const before = await UserModel.findById(customerId).select("tokenVersion refreshTokenHash isBlocked").lean();
    const suspended = await request(app).post(`/api/admin/customers/${customerId}/suspend`).set("Authorization", `Bearer ${adminToken}`);
    expect(suspended.status).toBe(200);
    expect(suspended.body.data).toMatchObject({ id: customerId.toString(), accountStatus: "SUSPENDED", isBlocked: true, totalBookings: 1 });
    const after = await UserModel.findById(customerId).select("tokenVersion refreshTokenHash isBlocked").lean();
    expect(after?.tokenVersion).toBe((before?.tokenVersion ?? 0) + 1);
    expect(after?.refreshTokenHash).toBeUndefined();
    expect((await request(app).post("/api/auth/login").send({ email: `${prefix}maya@example.test`, password: customerPassword })).status).toBe(403);
    expect((await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${customerToken}`)).status).toBe(401);
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId, ticketQuantity: 1 })).status).toBe(401);
    expect((await request(app).get("/api/admin/customers").query({ status: "SUSPENDED" }).set("Authorization", `Bearer ${adminToken}`)).body.data.map((row: { id: string }) => row.id)).toContain(customerId.toString());

    const audit = await AuditLogModel.find({ entityId: customerId.toString() }).sort({ createdAt: 1 }).lean();
    expect(audit[0]).toMatchObject({ actorId: adminId, action: "CUSTOMER_SUSPENDED", entityType: "User" });
    expect((await request(app).post(`/api/admin/customers/${customerId}/suspend`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    expect((await request(app).post(`/api/admin/customers/${organizerId}/suspend`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/admin/customers/${adminId}/suspend`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(403);

    const reactivated = await request(app).post(`/api/admin/customers/${customerId}/reactivate`).set("Authorization", `Bearer ${adminToken}`);
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.accountStatus).toBe("ACTIVE");
    expect((await request(app).post(`/api/admin/customers/${customerId}/reactivate`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    const login = await request(app).post("/api/auth/login").send({ email: `${prefix}maya@example.test`, password: customerPassword });
    expect(login.status).toBe(200);
    const history = await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${login.body.accessToken}`);
    expect(history.status).toBe(200);
    expect(history.body.data.map((booking: { reference: string }) => booking.reference)).toContain(bookingReference);
    const auditAfter = await AuditLogModel.find({ entityId: customerId.toString() }).sort({ createdAt: 1 }).lean();
    expect(auditAfter.map((entry) => entry.action)).toEqual(["CUSTOMER_SUSPENDED", "CUSTOMER_REACTIVATED"]);
    expect(auditAfter.every((entry) => entry.actorId?.toString() === adminId.toString())).toBe(true);
  }, 60000);
});
