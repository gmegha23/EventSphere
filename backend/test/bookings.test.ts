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
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const enabled = Boolean(process.env.MONGODB_URI);
const prefix = `booking-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
let customer: InstanceType<typeof UserModel>;
let otherCustomer: InstanceType<typeof UserModel>;
let organizerToken: string;
let adminToken: string;
let customerToken: string;
let otherCustomerToken: string;
let category: InstanceType<typeof EventCategoryModel>;
let venue: InstanceType<typeof VenueModel>;
let event: InstanceType<typeof EventModel> | undefined;
let ticket: InstanceType<typeof TicketTypeModel>;
const future = (days: number) => new Date(Date.now() + days * 86_400_000);

(enabled ? describe : describe.skip)("customer booking API", () => {
  beforeAll(async () => {
    await connectDatabase();
    customer = await UserModel.create({ email: `${prefix}customer@example.test`, name: "Booking Customer", passwordHash: "test-only-hash", role: "CUSTOMER" });
    otherCustomer = await UserModel.create({ email: `${prefix}other@example.test`, name: "Other Customer", passwordHash: "test-only-hash", role: "CUSTOMER" });
    const organizer = await UserModel.create({ email: `${prefix}organizer@example.test`, name: "Booking Organizer", passwordHash: "test-only-hash", role: "ORGANIZER" });
    const admin = await UserModel.create({ email: `${prefix}admin@example.test`, name: "Booking Admin", passwordHash: "test-only-hash", role: "ADMIN" });
    customerToken = signAccessToken(customer); otherCustomerToken = signAccessToken(otherCustomer); organizerToken = signAccessToken(organizer); adminToken = signAccessToken(admin);
    category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music` });
    venue = await VenueModel.create({ name: `${prefix}Hall`, address: "1 Main Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" });
  });
  beforeEach(async () => {
    const startsAt = future(14);
    event = await EventModel.create({
      code: `${prefix.slice(0, 12)}-${new mongoose.Types.ObjectId().toString().slice(-8)}`, title: "Booking API Event", description: "Event description",
      startsAt, endsAt: new Date(startsAt.getTime() + 3 * 60 * 60_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED",
      capacity: 5, availableSeats: 5, reservedSeats: 0, soldSeats: 0, organizerId: customer._id, categoryId: category._id, venueId: venue._id,
    });
    ticket = await TicketTypeModel.create({ eventId: event!._id, kind: "STANDARD", name: "General Admission", priceMinor: 2550, currency: "INR", capacity: 5, availableCount: 5, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: event!.startsAt });
  });
  afterEach(async () => {
    if (!event) return;
    const bookings = await BookingModel.find({ eventId: event._id }).select("_id");
    await CheckInModel.deleteMany({ bookingId: { $in: bookings.map((item) => item._id) } });
    await BookingItemModel.deleteMany({ bookingId: { $in: bookings.map((item) => item._id) } });
    await BookingModel.deleteMany({ eventId: event._id });
    await TicketTypeModel.deleteMany({ eventId: event._id });
    await EventModel.deleteOne({ _id: event._id });
  });
  afterAll(async () => {
    await VenueModel.deleteOne({ _id: venue?._id }); await EventCategoryModel.deleteOne({ _id: category?._id });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) }); await disconnectDatabase();
  });

  test("confirms a customer booking using server price and atomically sells inventory", async () => {
    const response = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 2 });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ status: "CONFIRMED", ticketQuantity: 2, totalPriceMinor: 5100, totalPrice: 51, currency: "INR", event: { id: event!.id, title: event!.title, venue: { name: venue.name } } });
    expect(response.body.data.reference).toMatch(/^ES-/);
    const saved = await BookingModel.findById(response.body.data.id);
    expect(saved?.totalMinor).toBe(5100);
    expect(await BookingItemModel.findOne({ bookingId: saved?._id })).toMatchObject({ quantity: 2, unitPriceMinor: 2550, totalPriceMinor: 5100 });
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 3, soldSeats: 2, reservedSeats: 0 });
    expect(await TicketTypeModel.findById(ticket._id)).toMatchObject({ availableCount: 3, soldCount: 2, reservedCount: 0 });
  });

  test("requires customer authentication and rejects forged roles", async () => {
    expect((await request(app).post("/api/bookings").send({ eventId: event!.id, ticketQuantity: 1 })).status).toBe(401);
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${organizerToken}`).send({ eventId: event!.id, ticketQuantity: 1 })).status).toBe(403);
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${adminToken}`).send({ eventId: event!.id, ticketQuantity: 1 })).status).toBe(403);
    expect(await BookingModel.countDocuments({ eventId: event!._id })).toBe(0);
  });

  test("lists only the authenticated customer's bookings and enforces ownership on details", async () => {
    const ownCreated = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1 });
    expect(ownCreated.status).toBe(201);
    const foreign = await BookingModel.create({ reference: `ES-${new mongoose.Types.ObjectId().toString().toUpperCase()}`, userId: otherCustomer._id, eventId: event!._id, status: "CONFIRMED", subtotalMinor: 2550, discountMinor: 0, taxMinor: 0, totalMinor: 2550, currency: "INR" });
    await BookingItemModel.create({ bookingId: foreign._id, ticketTypeId: ticket._id, ticketName: ticket.name, unitPriceMinor: ticket.priceMinor, quantity: 1, totalPriceMinor: ticket.priceMinor, currency: ticket.currency });

    const list = await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${customerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: ownCreated.body.data.id, reference: ownCreated.body.data.reference, event: { title: event!.title, category: category.name, venue: { name: venue.name } }, tickets: [{ quantity: 1, ticketName: ticket.name }] });
    expect(JSON.stringify(list.body)).not.toContain(otherCustomer.email);
    expect((await request(app).get(`/api/bookings/${ownCreated.body.data.id}`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/bookings/${foreign.id}`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(404);
    expect((await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${otherCustomerToken}`)).body.data).toHaveLength(1);
    expect((await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    expect((await request(app).get("/api/bookings/me")).status).toBe(401);
  });

  test("validates quantity and rejects unavailable or unpublished events", async () => {
    for (const ticketQuantity of [0, -1, 1.5, "2"]) expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity })).status).toBe(400);
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1, totalMinor: 1 })).status).toBe(400);
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: new mongoose.Types.ObjectId().toString(), ticketQuantity: 1 })).status).toBe(404);
    await EventModel.updateOne({ _id: event!._id }, { $set: { publicationStatus: "UNPUBLISHED" } });
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1 })).status).toBe(404);
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 5, soldSeats: 0 });
  });

  test("rejects excess inventory and concurrent requests cannot oversell", async () => {
    expect((await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 6 })).status).toBe(409);
    await EventModel.updateOne({ _id: event!._id }, { $set: { capacity: 3, availableSeats: 3 } });
    await TicketTypeModel.updateOne({ _id: ticket._id }, { $set: { capacity: 3, availableCount: 3 } });
    const send = () => request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 2 });
    const outcomes = await Promise.all([send(), send()]);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([201, 409]);
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 1, soldSeats: 2 });
    expect(await BookingModel.countDocuments({ eventId: event!._id, status: "CONFIRMED" })).toBe(1);
  });

  test("cancels only the owner's confirmed booking and restores its exact inventory once", async () => {
    const created = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 2 });
    const bookingId = created.body.data.id as string;
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${otherCustomerToken}`)).status).toBe(404);
    const cancelled = await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data).toMatchObject({ id: bookingId, status: "CANCELLED", quantity: 2 });
    expect((await BookingModel.findById(bookingId))?.status).toBe("CANCELLED");
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 5, soldSeats: 0 });
    expect(await TicketTypeModel.findById(ticket._id)).toMatchObject({ availableCount: 5, soldCount: 0 });
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${customerToken}`)).status).toBe(409);
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 5, soldSeats: 0 });
  });

  test("rejects cancellation after event start without changing status or inventory", async () => {
    const created = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1 });
    await EventModel.updateOne({ _id: event!._id }, { $set: { startsAt: new Date(Date.now() - 60_000) } });
    const response = await request(app).post(`/api/bookings/${created.body.data.id}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/event has started/i);
    expect((await BookingModel.findById(created.body.data.id))?.status).toBe("CONFIRMED");
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 4, soldSeats: 1 });
  });

  test("rolls back booking and ticket counters if event inventory restoration fails", async () => {
    const created = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1 });
    const update = jest.spyOn(EventModel, "updateOne").mockRejectedValueOnce(new Error("simulated event inventory failure"));
    const response = await request(app).post(`/api/bookings/${created.body.data.id}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    update.mockRestore();
    expect(response.status).toBe(500);
    expect((await BookingModel.findById(created.body.data.id))?.status).toBe("CONFIRMED");
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 4, soldSeats: 1 });
    expect(await TicketTypeModel.findById(ticket._id)).toMatchObject({ availableCount: 4, soldCount: 1 });
  });

  test("concurrent cancellations restore seats only once", async () => {
    const created = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 2 });
    const cancel = () => request(app).post(`/api/bookings/${created.body.data.id}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    const responses = await Promise.all([cancel(), cancel()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 5, soldSeats: 0 });
    expect(await TicketTypeModel.findById(ticket._id)).toMatchObject({ availableCount: 5, soldCount: 0 });
  });

  test("rolls back inventory when booking item persistence fails", async () => {
    const create = jest.spyOn(BookingItemModel, "create").mockRejectedValueOnce(new Error("simulated booking item failure"));
    const response = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId: event!.id, ticketQuantity: 1 });
    create.mockRestore();
    expect(response.status).toBe(500);
    expect(await BookingModel.countDocuments({ eventId: event!._id })).toBe(0);
    expect(await EventModel.findById(event!._id)).toMatchObject({ availableSeats: 5, soldSeats: 0 });
    expect(await TicketTypeModel.findById(ticket._id)).toMatchObject({ availableCount: 5, soldCount: 0 });
  });
});
