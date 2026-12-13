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
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI);
  uri.pathname = `/esab_${new mongoose.Types.ObjectId().toString().slice(-12)}`;
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `admin-booking-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const future = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);
let adminToken = "";
let customerToken = "";
let organizerToken = "";
let customerId: mongoose.Types.ObjectId;
let otherCustomerId: mongoose.Types.ObjectId;
let eventAId: mongoose.Types.ObjectId;
let eventBId: mongoose.Types.ObjectId;
let bookingAId: mongoose.Types.ObjectId;
let bookingAReference = "";

(enabled ? describe : describe.skip)("Admin all bookings API", () => {
  beforeAll(async () => {
    process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const [admin, customer, otherCustomer, organizer] = await UserModel.create([
      { email: `${prefix}admin@example.test`, name: "Bookings Admin", passwordHash: "test-only-hash", role: "ADMIN" },
      { email: `${prefix}buyer.one@example.test`, name: "Asha Customer", passwordHash: "test-only-hash", role: "CUSTOMER" },
      { email: `${prefix}buyer.two@example.test`, name: "Bina Customer", passwordHash: "test-only-hash", role: "CUSTOMER" },
      { email: `${prefix}organizer@example.test`, name: "Organizer Rowan", passwordHash: "test-only-hash", role: "ORGANIZER" },
    ]);
    customerId = customer._id; otherCustomerId = otherCustomer._id;
    adminToken = signAccessToken(admin); customerToken = signAccessToken(customer); organizerToken = signAccessToken(organizer);
    await OrganizerProfileModel.create({ userId: organizer._id, displayName: `${prefix}Rowan Live`, organizationName: `${prefix}Rowan Live`, status: "APPROVED" });
    const category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music` });
    const [venueA, venueB] = await VenueModel.create([
      { name: `${prefix}Hall A`, address: "1 Test Street", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
      { name: `${prefix}Hall B`, address: "2 Test Street", city: "Mumbai", country: "India", timezone: "Asia/Kolkata" },
    ]);
    const [eventA, eventB] = await EventModel.create([
      { code: `${prefix}A`, title: `${prefix}Indigo Concert`, description: "Fixture event", startsAt: future(72), endsAt: future(74), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 30, availableSeats: 30, reservedSeats: 0, soldSeats: 0, organizerId: organizer._id, categoryId: category._id, venueId: venueA._id },
      { code: `${prefix}B`, title: `${prefix}Night Market`, description: "Fixture event", startsAt: future(96), endsAt: future(98), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 30, availableSeats: 30, reservedSeats: 0, soldSeats: 0, organizerId: organizer._id, categoryId: category._id, venueId: venueB._id },
    ]);
    eventAId = eventA._id; eventBId = eventB._id;
    const [confirmedA, cancelledA, confirmedB] = await BookingModel.create([
      { reference: `ES-${prefix}CONFIRMED-A`, userId: customer._id, eventId: eventA._id, status: "CONFIRMED", subtotalMinor: 5000, discountMinor: 0, taxMinor: 0, totalMinor: 5000, currency: "INR" },
      { reference: `ES-${prefix}CANCELLED-A`, userId: otherCustomer._id, eventId: eventA._id, status: "CANCELLED", subtotalMinor: 10000, discountMinor: 0, taxMinor: 0, totalMinor: 10000, currency: "INR" },
      { reference: `ES-${prefix}CONFIRMED-B`, userId: otherCustomer._id, eventId: eventB._id, status: "CONFIRMED", subtotalMinor: 3000, discountMinor: 0, taxMinor: 0, totalMinor: 3000, currency: "INR" },
    ]);
    bookingAId = confirmedA._id; bookingAReference = confirmedA.reference;
    await BookingItemModel.create([
      { bookingId: confirmedA._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General Admission", unitPriceMinor: 2500, quantity: 2, totalPriceMinor: 5000, currency: "INR" },
      { bookingId: cancelledA._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Balcony", unitPriceMinor: 2500, quantity: 4, totalPriceMinor: 10000, currency: "INR" },
      { bookingId: confirmedB._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Early Access", unitPriceMinor: 3000, quantity: 1, totalPriceMinor: 3000, currency: "INR" },
    ]);
  }, 60000);

  afterAll(async () => {
    const bookings = await BookingModel.find({ reference: new RegExp(`^ES-${prefix}`, "i") }).select("_id").lean();
    const bookingIds = bookings.map(({ _id }) => _id);
    await BookingItemModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingModel.deleteMany({ _id: { $in: bookingIds } });
    await EventModel.deleteMany({ _id: { $in: [eventAId, eventBId].filter(Boolean) } });
    await VenueModel.deleteMany({ name: new RegExp(`^${prefix}`) });
    await EventCategoryModel.deleteMany({ slug: `${prefix}music` });
    await OrganizerProfileModel.deleteMany({ displayName: new RegExp(`^${prefix}`) });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  test("returns database-backed booking metrics and excludes cancelled sales from confirmed revenue", async () => {
    const response = await request(app).get("/api/admin/bookings/summary").set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ totalBookings: 3, confirmedBookings: 2, cancelledBookings: 1, confirmedRevenueMinor: 8000 });
    expect(response.body.data.confirmedRevenueMinor).not.toBe(18000);
  });

  test("lists every customer's bookings with pagination and supports customer, event, status, and date filters", async () => {
    const firstPage = await request(app).get("/api/admin/bookings").query({ page: 1, limit: 2 }).set("Authorization", `Bearer ${adminToken}`);
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.pagination).toEqual({ page: 1, limit: 2, total: 3, pages: 2 });
    expect(firstPage.body.data).toHaveLength(2);
    expect(firstPage.body.data.every((row: { customer: { id: string } }) => [customerId.toString(), otherCustomerId.toString()].includes(row.customer.id))).toBe(true);
    const secondPage = await request(app).get("/api/admin/bookings").query({ page: 2, limit: 2 }).set("Authorization", `Bearer ${adminToken}`);
    expect(secondPage.body.pagination).toEqual({ page: 2, limit: 2, total: 3, pages: 2 });
    expect(secondPage.body.data.map((row: { customer: { id: string } }) => row.customer.id)).toContain(customerId.toString());

    const customerSearch = await request(app).get("/api/admin/bookings").query({ q: `${prefix}buyer.two@example.test` }).set("Authorization", `Bearer ${adminToken}`);
    expect(customerSearch.body.pagination.total).toBe(2);
    const referenceSearch = await request(app).get("/api/admin/bookings").query({ q: bookingAReference }).set("Authorization", `Bearer ${adminToken}`);
    expect(referenceSearch.body.data.map((row: { id: string }) => row.id)).toEqual([bookingAId.toString()]);
    const idSearch = await request(app).get("/api/admin/bookings").query({ q: bookingAId.toString() }).set("Authorization", `Bearer ${adminToken}`);
    expect(idSearch.body.data.map((row: { id: string }) => row.id)).toEqual([bookingAId.toString()]);
    const eventSearch = await request(app).get("/api/admin/bookings").query({ q: `${prefix}Indigo Concert` }).set("Authorization", `Bearer ${adminToken}`);
    expect(eventSearch.body.pagination.total).toBe(2);
    const filtered = await request(app).get("/api/admin/bookings").query({ eventId: eventAId.toString(), status: "CANCELLED", from: new Date(Date.now() - 60_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString() }).set("Authorization", `Bearer ${adminToken}`);
    expect(filtered.body.pagination).toMatchObject({ total: 1, pages: 1 });
    expect(filtered.body.data[0]).toMatchObject({ status: "CANCELLED", event: { id: eventAId.toString() } });
  });

  test("returns booking details without sensitive authentication fields", async () => {
    const response = await request(app).get(`/api/admin/bookings/${bookingAId}`).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: bookingAId.toString(), reference: bookingAReference, status: "CONFIRMED", ticketQuantity: 2,
      customer: { name: "Asha Customer", email: `${prefix}buyer.one@example.test` },
      event: { title: `${prefix}Indigo Concert`, venue: { city: "Pune" } },
      organizer: { name: "Organizer Rowan", organizationName: `${prefix}Rowan Live` },
      tickets: [{ name: "General Admission", quantity: 2, unitPriceMinor: 2500, totalPriceMinor: 5000 }], totalMinor: 5000,
    });
    for (const field of ["passwordHash", "refreshTokenHash", "refreshTokenExpiresAt", "resetPasswordTokenHash", "tokenVersion"]) {
      expect(JSON.stringify(response.body)).not.toContain(field);
    }
    expect((await request(app).get("/api/admin/bookings/not-an-id").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get(`/api/admin/bookings/${new mongoose.Types.ObjectId()}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });

  test("rejects unauthenticated customers and organizers from every Admin bookings endpoint", async () => {
    const paths = ["/api/admin/bookings", "/api/admin/bookings/summary", `/api/admin/bookings/${bookingAId}`];
    for (const path of paths) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
      expect((await request(app).get(path).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    }
  });

  test("returns an empty page when the selected event has no matching status", async () => {
    const response = await request(app).get("/api/admin/bookings").query({ eventId: eventBId.toString(), status: "CANCELLED" }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ data: [], pagination: { total: 0, pages: 0 } });
  });
});
