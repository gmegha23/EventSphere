import "dotenv/config";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { BookingModel } from "../src/models/Booking.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";
import { EventModel } from "../src/models/Event.ts";
import { OrganizerProfileModel } from "../src/models/OrganizerProfile.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const enabled = Boolean(process.env.MONGODB_URI);
const prefix = `orgbk-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
let organizerA: InstanceType<typeof UserModel>;
let organizerB: InstanceType<typeof UserModel>;
let customer: InstanceType<typeof UserModel>;
let admin: InstanceType<typeof UserModel>;
let pendingOrganizer: InstanceType<typeof UserModel>;
let tokenA = "";
let tokenB = "";
let customerToken = "";
let adminToken = "";
let pendingToken = "";
let eventA: InstanceType<typeof EventModel>;
let eventB: InstanceType<typeof EventModel>;
let ticketTypeA: InstanceType<typeof TicketTypeModel>;

const future = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

(enabled ? describe : describe.skip)("Organizer bookings and dashboard API", () => {
  beforeAll(async () => {
    await connectDatabase();
    [organizerA, organizerB, customer, admin, pendingOrganizer] = await UserModel.create([
      { name: "Organizer A", email: `${prefix}a@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
      { name: "Organizer B", email: `${prefix}b@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
      { name: "Alice Customer", email: `${prefix}alice@example.test`, passwordHash: "test-only-hash", role: "CUSTOMER" },
      { name: "Admin User", email: `${prefix}admin@example.test`, passwordHash: "test-only-hash", role: "ADMIN" },
      { name: "Pending Organizer", email: `${prefix}pending@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
    ]);
    tokenA = signAccessToken(organizerA); tokenB = signAccessToken(organizerB);
    customerToken = signAccessToken(customer); adminToken = signAccessToken(admin); pendingToken = signAccessToken(pendingOrganizer);
    await OrganizerProfileModel.create([
      { userId: organizerA._id, displayName: `${prefix}Org A`, organizationName: `${prefix}Org A`, status: "APPROVED" },
      { userId: organizerB._id, displayName: `${prefix}Org B`, organizationName: `${prefix}Org B`, status: "APPROVED" },
      { userId: pendingOrganizer._id, displayName: `${prefix}Org Pending`, organizationName: `${prefix}Org Pending`, status: "PENDING" },
    ]);
    const category = await EventCategoryModel.create({ name: `${prefix}Category`, slug: `${prefix}category` });
    const [venueA, venueB] = await VenueModel.create([
      { name: `${prefix}Venue A`, address: "1 Main Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
      { name: `${prefix}Venue B`, address: "2 Main Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
    ]);
    [eventA, eventB] = await EventModel.create([
      { code: `${prefix}A`, title: `${prefix}Organizer A Event`, description: "Test event", startsAt: future(48), endsAt: future(50), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 20, availableSeats: 20, reservedSeats: 0, soldSeats: 0, organizerId: organizerA._id, categoryId: category._id, venueId: venueA._id },
      { code: `${prefix}B`, title: `${prefix}Organizer B Event`, description: "Test event", startsAt: future(72), endsAt: future(74), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 20, availableSeats: 20, reservedSeats: 0, soldSeats: 0, organizerId: organizerB._id, categoryId: category._id, venueId: venueB._id },
    ]);
    ticketTypeA = await TicketTypeModel.create({ eventId: eventA._id, kind: "STANDARD", name: "General Admission", priceMinor: 1250, currency: "INR", capacity: 20, availableCount: 20, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: eventA.startsAt });
    await TicketTypeModel.create({ eventId: eventB._id, kind: "STANDARD", name: "General Admission", priceMinor: 3000, currency: "INR", capacity: 20, availableCount: 20, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: eventB.startsAt });
  });

  afterAll(async () => {
    const ids = [eventA?._id, eventB?._id].filter(Boolean);
    const bookings = await BookingModel.find({ eventId: { $in: ids } }).select("_id");
    await BookingItemModel.deleteMany({ bookingId: { $in: bookings.map((booking) => booking._id) } });
    await BookingModel.deleteMany({ eventId: { $in: ids } });
    await TicketTypeModel.deleteMany({ eventId: { $in: ids } });
    await EventModel.deleteMany({ _id: { $in: ids } });
    await VenueModel.deleteMany({ name: new RegExp(`^${prefix}`) });
    await EventCategoryModel.deleteMany({ slug: new RegExp(`^${prefix}`) });
    await OrganizerProfileModel.deleteMany({ displayName: new RegExp(`^${prefix}`) });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  test("organizer sees only owned event bookings and cannot filter into another organizer's event", async () => {
    const confirmed = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: eventA.id, ticketQuantity: 1 });
    expect(confirmed.status).toBe(201);
    const otherBooking = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: eventB.id, ticketQuantity: 1 });
    expect(otherBooking.status).toBe(201);

    const own = await request(app).get("/api/organizer/bookings").set("Authorization", `Bearer ${tokenA}`);
    expect(own.status).toBe(200);
    expect(own.body.data).toHaveLength(1);
    expect(own.body.data[0]).toMatchObject({ reference: confirmed.body.data.reference, status: "CONFIRMED", ticketQuantity: 1, totalMinor: 1250, customer: { name: "Alice Customer", email: customer.email }, event: { id: eventA.id } });
    expect(own.body.data[0].event.title).toContain("Organizer A Event");
    expect((await request(app).get("/api/organizer/bookings").set("Authorization", `Bearer ${tokenB}`)).body.data[0].event.id).toBe(eventB.id);
    expect((await request(app).get(`/api/organizer/bookings?eventId=${eventB.id}`).set("Authorization", `Bearer ${tokenA}`)).status).toBe(404);
  });

  test("customer cancellation is reflected and cancelled revenue is excluded from organizer metrics", async () => {
    const first = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: eventA.id, ticketQuantity: 2 });
    const second = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: eventA.id, ticketQuantity: 1 });
    expect([first.status, second.status]).toEqual([201, 201]);

    const customerBookings = await request(app).get("/api/organizer/bookings").query({ q: "Alice", status: "CONFIRMED", page: 1, limit: 1 }).set("Authorization", `Bearer ${tokenA}`);
    expect(customerBookings.body.pagination).toMatchObject({ page: 1, limit: 1, total: 3, pages: 3 });
    const bookingId = first.body.data.id;
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(200);

    const cancelled = await request(app).get("/api/organizer/bookings").query({ q: first.body.data.reference, status: "CANCELLED" }).set("Authorization", `Bearer ${tokenA}`);
    expect(cancelled.body.data).toHaveLength(1);
    expect(cancelled.body.data[0]).toMatchObject({ id: bookingId, status: "CANCELLED", ticketQuantity: 2, totalMinor: 2500 });
    const dashboard = await request(app).get("/api/organizer/dashboard").set("Authorization", `Bearer ${tokenA}`);
    expect(dashboard.body.data).toMatchObject({ totalEvents: 1, publishedEvents: 1, totalBookings: 3, confirmedBookings: 2, cancelledBookings: 1, confirmedRevenueMinor: 2500 });
    expect(dashboard.body.data.confirmedRevenueMinor).not.toBe(5000);
  });

  test("blocks customers, admins, and pending organizers, and exposes no booking mutation route", async () => {
    for (const token of [customerToken, adminToken, pendingToken]) {
      expect((await request(app).get("/api/organizer/bookings").set("Authorization", `Bearer ${token}`)).status).toBe(403);
      expect((await request(app).get("/api/organizer/dashboard").set("Authorization", `Bearer ${token}`)).status).toBe(403);
    }
    const booking = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: eventA.id, ticketQuantity: 1 });
    const availableBefore = (await TicketTypeModel.findById(ticketTypeA._id))?.availableCount;
    expect((await request(app).post(`/api/bookings/${booking.body.data.id}/cancel`).set("Authorization", `Bearer ${tokenA}`)).status).toBe(403);
    expect((await request(app).patch(`/api/organizer/bookings/${booking.body.data.id}`).set("Authorization", `Bearer ${tokenA}`).send({ status: "CANCELLED" })).status).toBe(404);
    expect((await BookingModel.findById(booking.body.data.id))?.status).toBe("CONFIRMED");
    expect((await TicketTypeModel.findById(ticketTypeA._id))?.availableCount).toBe(availableBefore);
  });
});
