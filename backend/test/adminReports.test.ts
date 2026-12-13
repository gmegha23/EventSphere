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
  uri.pathname = `/esreports_${new mongoose.Types.ObjectId().toString().slice(-12)}`;
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `admin-report-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const at = (day: number, month = 4) => new Date(Date.UTC(2026, month - 1, day, 12));
let adminToken = "";
let customerToken = "";
let organizerToken = "";

(enabled ? describe : describe.skip)("Admin reports API", () => {
  beforeAll(async () => {
    process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const [admin, customer, organizer, pendingOrganizer] = await UserModel.create([
      { name: "Report Admin", email: `${prefix}admin@example.test`, passwordHash: "test-hash", role: "ADMIN" },
      { name: "Report Customer", email: `${prefix}customer@example.test`, passwordHash: "test-hash", role: "CUSTOMER" },
      { name: "Morgan Events", email: `${prefix}organizer@example.test`, passwordHash: "test-hash", role: "ORGANIZER" },
      { name: "Taylor Events", email: `${prefix}pending@example.test`, passwordHash: "test-hash", role: "ORGANIZER" },
    ]);
    adminToken = signAccessToken(admin); customerToken = signAccessToken(customer); organizerToken = signAccessToken(organizer);
    await OrganizerProfileModel.create([
      { userId: organizer._id, displayName: "Morgan Live", organizationName: "Morgan Concerts", status: "APPROVED" },
      { userId: pendingOrganizer._id, displayName: "Taylor Shows", organizationName: "Taylor Arts", status: "PENDING" },
    ]);
    const category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music`, active: true });
    const venue = await VenueModel.create({ name: `${prefix}Hall`, address: "1 Test Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" });
    const [eventA, eventB] = await EventModel.create([
      { code: `${prefix}A`, title: `${prefix}Summer, Sound`, description: "Report fixture", startsAt: at(20, 5), endsAt: new Date(at(20, 5).getTime() + 3_600_000), status: "PUBLISHED", approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", capacity: 10, availableSeats: 5, reservedSeats: 0, soldSeats: 5, featured: false, organizerId: organizer._id, categoryId: category._id, venueId: venue._id },
      { code: `${prefix}B`, title: `${prefix}Theater`, description: "Report fixture", startsAt: at(21, 5), endsAt: new Date(at(21, 5).getTime() + 3_600_000), status: "APPROVED", approvalStatus: "APPROVED", publicationStatus: "UNPUBLISHED", capacity: 20, availableSeats: 20, reservedSeats: 0, soldSeats: 0, featured: false, organizerId: organizer._id, categoryId: category._id, venueId: venue._id },
    ]);
    const [confirmedA, cancelledA, confirmedB, oldBooking] = await BookingModel.create([
      { reference: `${prefix}CONF-A`, userId: customer._id, eventId: eventA._id, status: "CONFIRMED", subtotalMinor: 2000, discountMinor: 0, taxMinor: 0, totalMinor: 2000, currency: "INR" },
      { reference: `${prefix}CANCEL-A`, userId: customer._id, eventId: eventA._id, status: "CANCELLED", subtotalMinor: 5000, discountMinor: 0, taxMinor: 0, totalMinor: 5000, currency: "INR" },
      { reference: `${prefix}CONF-B`, userId: customer._id, eventId: eventB._id, status: "CONFIRMED", subtotalMinor: 3000, discountMinor: 0, taxMinor: 0, totalMinor: 3000, currency: "INR" },
      { reference: `${prefix}OLD`, userId: customer._id, eventId: eventA._id, status: "CONFIRMED", subtotalMinor: 9000, discountMinor: 0, taxMinor: 0, totalMinor: 9000, currency: "INR" },
    ]);
    await BookingItemModel.create([
      { bookingId: confirmedA._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 1000, quantity: 2, totalPriceMinor: 2000, currency: "INR" },
      { bookingId: cancelledA._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 1000, quantity: 5, totalPriceMinor: 5000, currency: "INR" },
      { bookingId: confirmedB._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Balcony", unitPriceMinor: 3000, quantity: 1, totalPriceMinor: 3000, currency: "INR" },
      { bookingId: oldBooking._id, ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "General", unitPriceMinor: 3000, quantity: 3, totalPriceMinor: 9000, currency: "INR" },
    ]);
    for (const [booking, day] of [[confirmedA, 2], [cancelledA, 5], [confirmedB, 8]] as const) await BookingModel.collection.updateOne({ _id: booking._id }, { $set: { createdAt: at(day), updatedAt: at(day) } });
    await BookingModel.collection.updateOne({ _id: oldBooking._id }, { $set: { createdAt: at(3, 3), updatedAt: at(3, 3) } });
  }, 60000);

  afterAll(async () => {
    if (!mongoose.connection.db) return;
    await mongoose.connection.db.dropDatabase();
    await disconnectDatabase();
  });

  const range = { from: "2026-04-01", to: "2026-04-30" };

  test("event reports aggregate capacity and selected-period confirmed and cancelled sales accurately", async () => {
    const response = await request(app).get("/api/admin/reports/events").query({ ...range, q: "Summer", page: 1, limit: 5 }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({ total: 1, pages: 1 });
    expect(response.body.data[0]).toMatchObject({ title: `${prefix}Summer, Sound`, category: `${prefix}Music`, organizerName: "Morgan Events", capacity: 10, availableSeats: 5, ticketsSold: 2, confirmedBookings: 1, cancelledBookings: 1, confirmedRevenueMinor: 2000 });
  });

  test("organizer reports include event counts and selected-period confirmed booking revenue", async () => {
    const response = await request(app).get("/api/admin/reports/organizers").query({ ...range, status: "APPROVED", q: "Morgan" }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ name: "Morgan Events", organizationName: "Morgan Concerts", status: "APPROVED", totalEvents: 2, publishedEvents: 1, confirmedBookings: 2, confirmedRevenueMinor: 5000 });
  });

  test("revenue reports return monthly, event, organizer and status breakdowns excluding cancelled and out-of-range bookings", async () => {
    const response = await request(app).get("/api/admin/reports/revenue").query(range).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ grossConfirmedBookingAmountMinor: 5000, paymentSettlementAvailable: false });
    expect(response.body.data.monthlyRevenue).toEqual([{ month: "2026-04-01T00:00:00.000Z", confirmedRevenueMinor: 5000 }]);
    expect(response.body.data.bookingStatusDistribution).toEqual(expect.arrayContaining([{ status: "CONFIRMED", bookings: 2 }, { status: "CANCELLED", bookings: 1 }]));
    expect(response.body.data.revenueByEvent).toHaveLength(2);
    expect(response.body.data.revenueByOrganizer[0]).toMatchObject({ name: "Morgan Events", confirmedBookings: 2, confirmedRevenueMinor: 5000 });
  });

  test("booking report reuses searchable, status-filtered, date-bounded pagination", async () => {
    const response = await request(app).get("/api/admin/bookings").query({ q: `${prefix}CONF`, status: "CONFIRMED", from: "2026-04-01T00:00:00.000Z", to: "2026-04-30T23:59:59.999Z", page: 1, limit: 1 }).set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, pages: 2 });
    expect(response.body.data).toHaveLength(1);
  });

  test("empty period returns zero revenue and empty breakdowns; invalid date ranges are rejected", async () => {
    const empty = await request(app).get("/api/admin/reports/revenue").query({ from: "2025-01-01", to: "2025-01-31" }).set("Authorization", `Bearer ${adminToken}`);
    expect(empty.status).toBe(200);
    expect(empty.body.data.grossConfirmedBookingAmountMinor).toBe(0);
    expect(empty.body.data.monthlyRevenue).toEqual([]);
    expect(empty.body.data.revenueByEvent).toEqual([]);
    expect((await request(app).get("/api/admin/reports/events").query({ from: "2024-01-01", to: "2026-04-30" }).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
  });

  test("all report endpoints require Admin authorization", async () => {
    for (const path of ["/api/admin/reports/events", "/api/admin/reports/organizers", "/api/admin/reports/revenue"]) {
      expect((await request(app).get(path).query(range)).status).toBe(401);
      expect((await request(app).get(path).query(range).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
      expect((await request(app).get(path).query(range).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    }
  });
});
