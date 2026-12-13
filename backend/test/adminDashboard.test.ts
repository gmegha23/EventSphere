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
  uri.pathname = `/esad_${new mongoose.Types.ObjectId().toString().slice(-12)}`;
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `admin-dash-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const date = (day: number, month = 3) => new Date(Date.UTC(2026, month - 1, day, 12));
let adminId: mongoose.Types.ObjectId;
let adminToken = "";
let customerToken = "";
let organizerToken = "";

(enabled ? describe : describe.skip)("Admin dashboard analytics API", () => {
  beforeAll(async () => {
    process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const [admin, customerA, customerB, organizerA, organizerB] = await UserModel.create([
      { name: "Dashboard Admin", email: `${prefix}admin@example.test`, passwordHash: "test-only-hash", role: "ADMIN" },
      { name: "Asha Dashboard", email: `${prefix}asha@example.test`, passwordHash: "test-only-hash", role: "CUSTOMER" },
      { name: "Bina Dashboard", email: `${prefix}bina@example.test`, passwordHash: "test-only-hash", role: "CUSTOMER" },
      { name: "Rowan Dashboard", email: `${prefix}rowan@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
      { name: "Sam Dashboard", email: `${prefix}sam@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
    ]);
    adminId = admin._id; adminToken = signAccessToken(admin); customerToken = signAccessToken(customerA); organizerToken = signAccessToken(organizerA);
    await OrganizerProfileModel.create([
      { userId: organizerA._id, displayName: `${prefix}Rowan Live`, organizationName: `${prefix}Rowan Live`, status: "APPROVED", approvedAt: date(3) },
      { userId: organizerB._id, displayName: `${prefix}Sam Events`, organizationName: `${prefix}Sam Events`, status: "PENDING" },
    ]);
    const [music, theater] = await EventCategoryModel.create([
      { name: `${prefix}Music`, slug: `${prefix}music`, active: true },
      { name: `${prefix}Theater`, slug: `${prefix}theater`, active: true },
    ]);
    const [hallA, hallB] = await VenueModel.create([
      { name: `${prefix}Hall A`, address: "1 Test Way", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
      { name: `${prefix}Hall B`, address: "2 Test Way", city: "Mumbai", country: "India", timezone: "Asia/Kolkata" },
    ]);
    const [eventA, eventB, pendingEvent, rejectedEvent] = await EventModel.create([
      { code: `${prefix}A`, title: `${prefix}Indigo Concert`, description: "Dashboard fixture", startsAt: date(20, 5), endsAt: new Date(date(20, 5).getTime() + 3_600_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", publishedAt: date(6), reviewedAt: date(5), reviewedBy: admin._id, createdAt: date(1), updatedAt: date(5), capacity: 40, availableSeats: 30, reservedSeats: 0, soldSeats: 10, featured: false, organizerId: organizerA._id, categoryId: music._id, venueId: hallA._id },
      { code: `${prefix}B`, title: `${prefix}Theater Night`, description: "Dashboard fixture", startsAt: date(21, 5), endsAt: new Date(date(21, 5).getTime() + 3_600_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", publishedAt: date(2, 2), reviewedAt: date(28, 2), reviewedBy: admin._id, createdAt: date(15, 2), updatedAt: date(28, 2), capacity: 40, availableSeats: 32, reservedSeats: 0, soldSeats: 8, featured: false, organizerId: organizerB._id, categoryId: theater._id, venueId: hallB._id },
      { code: `${prefix}C`, title: `${prefix}Pending Showcase`, description: "Dashboard fixture", startsAt: date(25, 5), endsAt: new Date(date(25, 5).getTime() + 3_600_000), status: "PENDING_REVIEW", approvalStatus: "PENDING_REVIEW", publicationStatus: "UNPUBLISHED", createdAt: date(2), updatedAt: date(12), capacity: 20, availableSeats: 20, reservedSeats: 0, soldSeats: 0, featured: false, organizerId: organizerA._id, categoryId: music._id, venueId: hallA._id },
      { code: `${prefix}D`, title: `${prefix}Rejected Showcase`, description: "Dashboard fixture", startsAt: date(26, 5), endsAt: new Date(date(26, 5).getTime() + 3_600_000), status: "REJECTED", approvalStatus: "REJECTED", publicationStatus: "UNPUBLISHED", reviewedAt: date(14), reviewedBy: admin._id, createdAt: date(3), updatedAt: date(14), capacity: 20, availableSeats: 20, reservedSeats: 0, soldSeats: 0, featured: false, organizerId: organizerB._id, categoryId: theater._id, venueId: hallB._id },
    ]);
    const [confirmedA1, confirmedA2, cancelledA, confirmedB, outsideRange] = await BookingModel.create([
      { reference: `ES-${prefix}MUSIC-1`, userId: customerA._id, eventId: eventA._id, status: "CONFIRMED", subtotalMinor: 5000, discountMinor: 0, taxMinor: 0, totalMinor: 5000, currency: "INR" },
      { reference: `ES-${prefix}MUSIC-2`, userId: customerA._id, eventId: eventA._id, status: "CONFIRMED", subtotalMinor: 2500, discountMinor: 0, taxMinor: 0, totalMinor: 2500, currency: "INR" },
      { reference: `ES-${prefix}MUSIC-CANCEL`, userId: customerB._id, eventId: eventA._id, status: "CANCELLED", subtotalMinor: 7500, discountMinor: 0, taxMinor: 0, totalMinor: 7500, currency: "INR" },
      { reference: `ES-${prefix}THEATER-1`, userId: customerB._id, eventId: eventB._id, status: "CONFIRMED", subtotalMinor: 15000, discountMinor: 0, taxMinor: 0, totalMinor: 15000, currency: "INR" },
      { reference: `ES-${prefix}THEATER-OLD`, userId: customerB._id, eventId: eventB._id, status: "CONFIRMED", subtotalMinor: 9000, discountMinor: 0, taxMinor: 0, totalMinor: 9000, currency: "INR" },
    ]);
    await BookingItemModel.create([
      { bookingId: confirmedA1._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 2500, quantity: 2, totalPriceMinor: 5000, currency: "INR" },
      { bookingId: confirmedA2._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 2500, quantity: 1, totalPriceMinor: 2500, currency: "INR" },
      { bookingId: cancelledA._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 2500, quantity: 3, totalPriceMinor: 7500, currency: "INR" },
      { bookingId: confirmedB._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Balcony", unitPriceMinor: 3000, quantity: 5, totalPriceMinor: 15000, currency: "INR" },
      { bookingId: outsideRange._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Balcony", unitPriceMinor: 3000, quantity: 3, totalPriceMinor: 9000, currency: "INR" },
    ]);
    for (const user of [customerA, customerB, organizerA, organizerB]) await UserModel.collection.updateOne({ _id: user._id }, { $set: { createdAt: date(4) } });
    for (const profile of await OrganizerProfileModel.find({ userId: { $in: [organizerA._id, organizerB._id] } }).select("_id userId").lean()) {
      const createdAt = profile.userId.toString() === organizerA._id.toString() ? date(3) : date(4);
      await OrganizerProfileModel.collection.updateOne({ _id: profile._id }, { $set: { createdAt } });
    }
    await EventModel.collection.updateMany({ _id: { $in: [eventA._id, pendingEvent._id, rejectedEvent._id] } }, { $set: { createdAt: date(2) } });
    await EventModel.collection.updateOne({ _id: eventB._id }, { $set: { createdAt: date(15, 2) } });
    await EventModel.collection.updateOne({ _id: pendingEvent._id }, { $set: { updatedAt: date(12) } });
    await BookingModel.collection.updateOne({ _id: confirmedA1._id }, { $set: { createdAt: date(5), updatedAt: date(5) } });
    await BookingModel.collection.updateOne({ _id: confirmedA2._id }, { $set: { createdAt: date(10), updatedAt: date(10) } });
    await BookingModel.collection.updateOne({ _id: cancelledA._id }, { $set: { createdAt: date(10), updatedAt: date(18) } });
    await BookingModel.collection.updateOne({ _id: confirmedB._id }, { $set: { createdAt: date(20), updatedAt: date(20) } });
    await BookingModel.collection.updateOne({ _id: outsideRange._id }, { $set: { createdAt: date(5, 4), updatedAt: date(5, 4) } });
  }, 60000);

  afterAll(async () => {
    const users = await UserModel.find({ email: new RegExp(`^${prefix}`, "i") }).select("_id").lean();
    const userIds = users.map(({ _id }) => _id);
    const events = await EventModel.find({ code: new RegExp(`^${prefix}`, "i") }).select("_id").lean();
    const eventIds = events.map(({ _id }) => _id);
    const bookings = await BookingModel.find({ $or: [{ userId: { $in: userIds } }, { eventId: { $in: eventIds } }] }).select("_id").lean();
    const bookingIds = bookings.map(({ _id }) => _id);
    await BookingItemModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingModel.deleteMany({ _id: { $in: bookingIds } });
    await EventModel.deleteMany({ _id: { $in: eventIds } });
    await VenueModel.deleteMany({ name: new RegExp(`^${prefix}`, "i") });
    await EventCategoryModel.deleteMany({ slug: new RegExp(`^${prefix}`, "i") });
    await OrganizerProfileModel.deleteMany({ userId: { $in: userIds } });
    await UserModel.deleteMany({ _id: { $in: userIds } });
    await disconnectDatabase();
  });

  test("returns lifetime totals and selected-period metrics from every customer and event", async () => {
    const response = await request(app).get("/api/admin/dashboard/summary").query({ from: "2026-03-01", to: "2026-03-31" }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data.lifetime).toMatchObject({
      totalCustomers: 2, totalOrganizers: 2, pendingOrganizerApplications: 1, approvedOrganizers: 1,
      totalEvents: 4, publishedEvents: 2, pendingEventReviews: 1,
      totalBookings: 5, confirmedBookings: 4, cancelledBookings: 1, confirmedRevenueMinor: 31500,
    });
    expect(response.body.data.period).toMatchObject({
      newCustomers: 2, newOrganizerApplications: 2, newEvents: 3, publishedEvents: 1,
      pendingSubmissions: 1, approvedEvents: 1, rejectedEvents: 1,
      totalBookings: 4, confirmedBookings: 3, cancelledBookings: 1, confirmedRevenueMinor: 22500,
    });
  });

  test("aggregates monthly bookings, category distribution, top events and organizers", async () => {
    const { body } = await request(app).get("/api/admin/dashboard/summary").query({ from: "2026-03-01", to: "2026-03-31" }).set("Authorization", `Bearer ${adminToken}`);
    const { analytics } = body.data;
    expect(analytics.monthlyBookings).toEqual([{ month: "2026-03-01T00:00:00.000Z", totalBookings: 4, confirmedBookings: 3, cancelledBookings: 1, confirmedRevenueMinor: 22500 }]);
    expect(analytics.bookingStatusDistribution).toEqual(expect.arrayContaining([{ status: "CONFIRMED", bookings: 3 }, { status: "CANCELLED", bookings: 1 }]));
    expect(analytics.eventCategoryDistribution).toEqual(expect.arrayContaining([{ category: `${prefix}Music`, bookings: 3 }, { category: `${prefix}Theater`, bookings: 1 }]));
    expect(analytics.topEventsByTickets[0]).toMatchObject({ title: `${prefix}Theater Night`, ticketQuantity: 5, confirmedRevenueMinor: 15000 });
    expect(analytics.topOrganizersByRevenue[0]).toMatchObject({ name: "Sam Dashboard", organizationName: `${prefix}Sam Events`, confirmedRevenueMinor: 15000 });
  });

  test("returns only activity recorded in the selected period", async () => {
    const { body } = await request(app).get("/api/admin/dashboard/summary").query({ from: "2026-03-01", to: "2026-03-31" }).set("Authorization", `Bearer ${adminToken}`);
    const types = body.data.recentActivity.map((item: { type: string }) => item.type);
    for (const type of ["BOOKING", "CUSTOMER_REGISTERED", "ORGANIZER_REGISTERED", "EVENT_SUBMITTED", "EVENT_APPROVED", "EVENT_REJECTED", "BOOKING_CANCELLED"]) expect(types).toContain(type);
    expect(body.data.recentActivity.every((item: { occurredAt: string }) => item.occurredAt >= "2026-03-01" && item.occurredAt < "2026-04-01")).toBe(true);
  });

  test("validates date order and caps custom ranges at 366 days", async () => {
    expect((await request(app).get("/api/admin/dashboard/summary").query({ from: "2026-03-31", to: "2026-03-01" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get("/api/admin/dashboard/summary").query({ from: "2025-01-01", to: "2026-12-31" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get("/api/admin/dashboard/summary").query({ from: "not-a-date", to: "2026-03-31" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
  });

  test("requires an Admin session and rejects customers and organizers", async () => {
    const path = "/api/admin/dashboard/summary?from=2026-03-01&to=2026-03-31";
    expect((await request(app).get(path)).status).toBe(401);
    expect((await request(app).get(path).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
    expect((await request(app).get(path).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
  });

  test("returns zero totals and empty analytics when there is no platform activity", async () => {
    const users = await UserModel.find({ email: new RegExp(`^${prefix}`, "i"), role: { $ne: "ADMIN" } }).select("_id").lean();
    const userIds = users.map(({ _id }) => _id);
    const events = await EventModel.find({ code: new RegExp(`^${prefix}`, "i") }).select("_id").lean();
    const eventIds = events.map(({ _id }) => _id);
    const bookings = await BookingModel.find({ eventId: { $in: eventIds } }).select("_id").lean();
    const bookingIds = bookings.map(({ _id }) => _id);
    await BookingItemModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingModel.deleteMany({ _id: { $in: bookingIds } });
    await EventModel.deleteMany({ _id: { $in: eventIds } });
    await OrganizerProfileModel.deleteMany({ userId: { $in: userIds } });
    await UserModel.deleteMany({ _id: { $in: userIds } });
    const { body, status } = await request(app).get("/api/admin/dashboard/summary").query({ from: "2026-03-01", to: "2026-03-31" }).set("Authorization", `Bearer ${adminToken}`);
    expect(status).toBe(200);
    expect(body.data.lifetime).toMatchObject({ totalCustomers: 0, totalOrganizers: 0, totalEvents: 0, totalBookings: 0, confirmedRevenueMinor: 0 });
    expect(body.data.period).toMatchObject({ newCustomers: 0, newEvents: 0, totalBookings: 0, confirmedRevenueMinor: 0 });
    expect(body.data.analytics).toMatchObject({ monthlyBookings: [], bookingStatusDistribution: [], eventCategoryDistribution: [], topEventsByTickets: [], topOrganizersByRevenue: [] });
    expect(body.data.recentActivity).toEqual([]);
  });
});
