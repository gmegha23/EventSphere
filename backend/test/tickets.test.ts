import "dotenv/config";
import { jest } from "@jest/globals";
process.env.JWT_SECRET ??= "phase2-test-secret-with-at-least-thirty-two-characters";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { BookingModel } from "../src/models/Booking.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { CheckInModel } from "../src/models/CheckIn.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";
import { EventModel } from "../src/models/Event.ts";
import { OrganizerProfileModel } from "../src/models/OrganizerProfile.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI); uri.pathname = `/estickets_${new mongoose.Types.ObjectId().toString().slice(-12)}`; return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `ticket-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const future = (days: number) => new Date(Date.now() + days * 86_400_000);

(enabled ? describe : describe.skip)("single QR ticket and organizer check-in APIs", () => {
  let customerId = ""; let customerToken = ""; let otherCustomerToken = ""; let organizerId = ""; let organizerToken = ""; let otherOrganizerToken = ""; let adminToken = ""; let eventId = ""; let secondEventId = ""; let categoryId = "";
  beforeAll(async () => {
    process.env.MONGODB_URI = isolatedMongoUri; await connectDatabase();
    const [customer, otherCustomer, organizer, otherOrganizer, admin] = await UserModel.create([
      { email: `${prefix}customer@example.test`, name: "Ticket Customer", passwordHash: "test-hash", role: "CUSTOMER" },
      { email: `${prefix}other@example.test`, name: "Other Ticket Customer", passwordHash: "test-hash", role: "CUSTOMER" },
      { email: `${prefix}organizer@example.test`, name: "Ticket Organizer", passwordHash: "test-hash", role: "ORGANIZER" },
      { email: `${prefix}other-org@example.test`, name: "Other Ticket Organizer", passwordHash: "test-hash", role: "ORGANIZER" },
      { email: `${prefix}admin@example.test`, name: "Ticket Admin", passwordHash: "test-hash", role: "ADMIN" },
    ]);
    customerId = customer.id; customerToken = signAccessToken(customer); otherCustomerToken = signAccessToken(otherCustomer); organizerId = organizer.id; organizerToken = signAccessToken(organizer); otherOrganizerToken = signAccessToken(otherOrganizer); adminToken = signAccessToken(admin);
    await OrganizerProfileModel.create([
      { userId: organizer._id, displayName: `${prefix}Org`, organizationName: `${prefix}Org`, status: "APPROVED" },
      { userId: otherOrganizer._id, displayName: `${prefix}OtherOrg`, organizationName: `${prefix}OtherOrg`, status: "APPROVED" },
    ]);
    const category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music` }); categoryId = category.id;
    const venue = await VenueModel.create({ name: `${prefix}Hall`, address: "1 Test Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" });
    const startsAt = future(5);
    const [event, secondEvent] = await EventModel.create([
      { code: `${prefix}ONE`, title: `${prefix}Ticket Event`, description: "Ticket fixture", startsAt, endsAt: new Date(startsAt.getTime() + 7_200_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 30, availableSeats: 30, reservedSeats: 0, soldSeats: 0, organizerId: organizer._id, categoryId: category._id, venueId: venue._id },
      { code: `${prefix}TWO`, title: `${prefix}Second Event`, description: "Event start test", startsAt, endsAt: new Date(startsAt.getTime() + 7_200_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 10, availableSeats: 10, reservedSeats: 0, soldSeats: 0, organizerId: organizer._id, categoryId: category._id, venueId: venue._id },
    ]);
    eventId = event.id; secondEventId = secondEvent.id;
    await TicketTypeModel.create({ eventId: event._id, kind: "STANDARD", name: "General Admission", priceMinor: 1200, currency: "INR", capacity: 30, availableCount: 30, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: event.startsAt });
    await TicketTypeModel.create({ eventId: secondEvent._id, kind: "STANDARD", name: "Standard", priceMinor: 900, currency: "INR", capacity: 10, availableCount: 10, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: secondEvent.startsAt });
  }, 60000);

  afterAll(async () => {
    const bookings = await BookingModel.find({ eventId: { $in: [eventId, secondEventId] } }).select("_id").lean(); const ids = bookings.map((booking) => booking._id);
    await CheckInModel.deleteMany({ bookingId: { $in: ids } }); await BookingItemModel.deleteMany({ bookingId: { $in: ids } }); await BookingModel.deleteMany({ _id: { $in: ids } });
    await TicketTypeModel.deleteMany({ eventId: { $in: [eventId, secondEventId] } }); await EventModel.deleteMany({ _id: { $in: [eventId, secondEventId] } });
    await VenueModel.deleteMany({ name: new RegExp(`^${prefix}`) }); await EventCategoryModel.deleteMany({ _id: categoryId }); await OrganizerProfileModel.deleteMany({ displayName: new RegExp(`^${prefix}`) }); await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  async function book(event = eventId, quantity = 1) {
    return request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event, ticketQuantity: quantity });
  }

  test("creates exactly one secure QR ticket for any confirmed booking and only exposes it to its customer", async () => {
    const created = await book(eventId, 3);
    expect(created.status).toBe(201); expect(created.body.data.ticketToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const bookingId = created.body.data.id;
    expect(await CheckInModel.countDocuments({ bookingId })).toBe(1);
    const saved = await CheckInModel.findOne({ bookingId }).select("+tokenHash +tokenCiphertext +tokenIv +tokenAuthTag").lean();
    expect(saved?.status).toBe("VALID"); expect(saved?.tokenHash).not.toBe(created.body.data.ticketToken);
    const first = await request(app).get(`/api/bookings/${bookingId}/ticket`).set("Authorization", `Bearer ${customerToken}`);
    const refreshed = await request(app).get(`/api/bookings/${bookingId}/ticket`).set("Authorization", `Bearer ${customerToken}`);
    expect(first.body.data.token).toBe(created.body.data.ticketToken); expect(refreshed.body.data.token).toBe(first.body.data.token);
    expect(first.body.data).toMatchObject({ status: "VALID", booking: { ticketQuantity: 3 } });
    const bookingList = await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${customerToken}`);
    expect(bookingList.body.data[0].ticketStatus).toBe("VALID"); expect(JSON.stringify(bookingList.body)).not.toContain(created.body.data.ticketToken);
    expect((await request(app).get(`/api/bookings/${bookingId}/ticket`).set("Authorization", `Bearer ${otherCustomerToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/bookings/${bookingId}/ticket`).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    expect(JSON.stringify(first.body)).not.toContain("tokenHash");
    expect((await request(app).get(`/api/bookings/${bookingId}/ticket`)).status).toBe(401);
  });

  test("checks in the entire booking once, enforces event ownership, and calculates ticket quantities", async () => {
    const booking = await book(eventId, 3); const token = booking.body.data.ticketToken;
    expect((await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${otherOrganizerToken}`).send({ token })).status).toBe(403);
    expect((await request(app).post("/api/organizer/tickets/verify").send({ token })).status).toBe(401);
    expect((await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${otherCustomerToken}`).send({ token })).status).toBe(403);
    expect((await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${adminToken}`).send({ token })).status).toBe(403);
    const [first, concurrent] = await Promise.all([
      request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token }),
      request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token }),
    ]);
    expect([first.status, concurrent.status].sort()).toEqual([200, 409]);
    const success = first.status === 200 ? first : concurrent;
    expect(success.body.data).toMatchObject({ result: "VALID", status: "CHECKED_IN", booking: { ticketQuantity: 3 }, customer: { name: "Ticket Customer" } });
    expect((await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token })).body.error).toBe("ALREADY_CHECKED_IN");
    const cancellation = await request(app).post(`/api/bookings/${booking.body.data.id}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    expect(cancellation.status).toBe(409); expect(cancellation.body.error).toMatch(/checked-in booking cannot be cancelled/i);
    expect((await CheckInModel.findOne({ bookingId: booking.body.data.id }))?.staffUserId?.toString()).toBe(organizerId);
    const summary = await request(app).get("/api/organizer/tickets/summary").set("Authorization", `Bearer ${organizerToken}`);
    expect(summary.body.data).toMatchObject({ totalBookings: 2, totalTicketsSold: 6, ticketsCheckedIn: 3, ticketsNotCheckedIn: 3, cancelledBookings: 0 });
    const history = await request(app).get("/api/organizer/tickets/check-ins").query({ q: "Ticket Customer", page: 1, limit: 1 }).set("Authorization", `Bearer ${organizerToken}`);
    expect(history.status).toBe(200); expect(history.body.pagination).toMatchObject({ total: 1, pages: 1 }); expect(history.body.data[0].ticketQuantity).toBe(3);
  });

  test("rejects invalid tokens, invalidates cancelled tickets, and rejects check-in after the event starts", async () => {
    expect((await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token: "invalid-token-value-long-enough-to-validate" })).body.error).toBe("INVALID_TICKET");
    const cancelledBooking = await book(eventId, 2); const bookingId = cancelledBooking.body.data.id; const token = cancelledBooking.body.data.ticketToken;
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/bookings/${bookingId}/ticket`).set("Authorization", `Bearer ${customerToken}`)).body.data.status).toBe("CANCELLED");
    const cancelledScan = await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token });
    expect(cancelledScan.status).toBe(409); expect(cancelledScan.body.error).toBe("CANCELLED");

    const startedBooking = await book(secondEventId, 1);
    await EventModel.updateOne({ _id: secondEventId }, { $set: { startsAt: new Date(Date.now() - 60_000) } });
    const startedScan = await request(app).post("/api/organizer/tickets/verify").set("Authorization", `Bearer ${organizerToken}`).send({ token: startedBooking.body.data.ticketToken });
    expect(startedScan.status).toBe(409); expect(startedScan.body.error).toBe("EVENT_STARTED");
    expect((await CheckInModel.findOne({ bookingId: startedBooking.body.data.id }))?.status).toBe("VALID");
  });

  test("rejects invalid inputs and does not create tickets for failed booking attempts", async () => {
    const before = await CheckInModel.countDocuments();
    for (const quantity of [0, -1, 1.5]) expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId, ticketQuantity: quantity })).status).toBe(400);
    const full = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId, ticketQuantity: 1000 });
    expect(full.status).toBe(409);
    expect(await CheckInModel.countDocuments()).toBe(before);
  });
});
