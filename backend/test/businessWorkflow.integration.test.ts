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
import { hashPassword } from "../src/utils/password.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI);
  uri.pathname = `/esworkflow_${new mongoose.Types.ObjectId().toString().slice(-12)}`;
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `workflow-${new mongoose.Types.ObjectId()}-`;
const app = createApp();

(enabled ? describe : describe.skip)("complete EventSphere customer booking workflow", () => {
  let adminId = "";
  let organizerId = "";
  let organizerProfileId = "";
  let customerToken = "";
  let organizerToken = "";
  let adminToken = "";
  let categoryId = "";
  let eventId = "";
  let bookingId = "";
  let ticketTypeId = "";

  beforeAll(async () => {
    process.env.MONGODB_URI = isolatedMongoUri;
    await connectDatabase();
    const admin = await UserModel.create({ email: `${prefix}admin@example.test`, name: "Workflow Admin", passwordHash: await hashPassword("AdminWorkflow123!"), role: "ADMIN" });
    adminId = admin.id;
    const category = await EventCategoryModel.create({ name: `${prefix}Music`, slug: `${prefix}music` });
    categoryId = category.id;
  }, 60000);

  afterAll(async () => {
    const bookings = eventId ? await BookingModel.find({ eventId }).select("_id").lean() : [];
    const bookingIds = bookings.map(({ _id }) => _id);
    await CheckInModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingItemModel.deleteMany({ bookingId: { $in: bookingIds } });
    await BookingModel.deleteMany({ _id: { $in: bookingIds } });
    if (eventId) {
      await TicketTypeModel.deleteMany({ eventId });
      await EventModel.deleteOne({ _id: eventId });
    }
    await VenueModel.deleteMany({ name: new RegExp(`^${prefix}`) });
    if (categoryId) await EventCategoryModel.deleteMany({ _id: categoryId });
    if (organizerId) await OrganizerProfileModel.deleteMany({ userId: organizerId });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  test("registers and approves an organizer, publishes an event, books/cancels tickets, and reflects reporting metrics", async () => {
    const customerRegistration = await request(app).post("/api/auth/register").send({
      name: "Workflow Customer", email: `${prefix}customer@example.test`, password: "CustomerWorkflow123!", confirmPassword: "CustomerWorkflow123!",
    });
    expect(customerRegistration.status).toBe(201);
    expect(customerRegistration.body.user.role).toBe("CUSTOMER");
    const customerLogin = await request(app).post("/api/auth/login").send({ email: `${prefix}customer@example.test`, password: "CustomerWorkflow123!" });
    expect(customerLogin.status).toBe(200);
    customerToken = customerLogin.body.accessToken;

    const organizerRegistration = await request(app).post("/api/auth/organizer/register").send({
      name: "Workflow Organizer", email: `${prefix}organizer@example.test`, password: "OrganizerWorkflow123!", confirmPassword: "OrganizerWorkflow123!", organizationName: "Workflow Events",
    });
    expect(organizerRegistration.status).toBe(201);
    expect(organizerRegistration.body.user.organizerStatus).toBe("PENDING");
    organizerToken = organizerRegistration.body.accessToken;
    organizerId = organizerRegistration.body.user.id;
    organizerProfileId = (await OrganizerProfileModel.findOne({ userId: organizerId }).select("_id").lean())!._id.toString();
    const organizerLogin = await request(app).post("/api/auth/login").send({ email: `${prefix}organizer@example.test`, password: "OrganizerWorkflow123!" });
    expect(organizerLogin.status).toBe(200);
    organizerToken = organizerLogin.body.accessToken;

    const adminLogin = await request(app).post("/api/auth/login").send({ email: `${prefix}admin@example.test`, password: "AdminWorkflow123!" });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.accessToken;
    const approval = await request(app).patch(`/api/admin/organizers/${organizerProfileId}/approve`).set("Authorization", `Bearer ${adminToken}`);
    expect(approval.status).toBe(200);
    expect(approval.body.data.status).toBe("APPROVED");

    const startsAt = new Date(Date.now() + 10 * 86_400_000);
    const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60_000);
    const eventCreated = await request(app).post("/api/organizer/events").set("Authorization", `Bearer ${organizerToken}`).send({
      code: `${prefix}LIVE`, title: `${prefix} Live Concert`, description: "End-to-end workflow fixture", categoryId,
      venue: { name: `${prefix} Hall`, address: "1 Test Road", city: "Pune", country: "India", timezone: "Asia/Kolkata" },
      startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), ticketPrice: 125, totalSeats: 20,
    });
    expect(eventCreated.status).toBe(201);
    eventId = eventCreated.body.data.id;
    expect(eventCreated.body.data.status).toBe("DRAFT");
    const submission = await request(app).post(`/api/organizer/events/${eventId}/submit`).set("Authorization", `Bearer ${organizerToken}`);
    expect(submission.status).toBe(200);
    expect(submission.body.data.status).toBe("PENDING_REVIEW");
    expect((await request(app).patch(`/api/admin/events/${eventId}/approve`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).patch(`/api/admin/events/${eventId}/publish`).set("Authorization", `Bearer ${adminToken}`)).body.data.publicationStatus).toBe("PUBLISHED");
    expect((await request(app).get(`/api/events/${eventId}`)).status).toBe(200);
    ticketTypeId = (await TicketTypeModel.findOne({ eventId }).select("_id").lean())!._id.toString();

    const booking = await request(app).post("/api/bookings").set("Authorization", `Bearer ${customerToken}`).send({ eventId, ticketQuantity: 2 });
    expect(booking.status).toBe(201);
    bookingId = booking.body.data.id;
    expect(booking.body.data).toMatchObject({ status: "CONFIRMED", ticketQuantity: 2, totalPriceMinor: 25000 });
    expect((await EventModel.findById(eventId))?.availableSeats).toBe(18);
    expect((await TicketTypeModel.findById(ticketTypeId))?.availableCount).toBe(18);

    const organizerBookings = await request(app).get("/api/organizer/bookings").set("Authorization", `Bearer ${organizerToken}`);
    expect(organizerBookings.status).toBe(200);
    expect(organizerBookings.body.data.some((row: { id: string }) => row.id === bookingId)).toBe(true);
    const adminBookings = await request(app).get("/api/admin/bookings").set("Authorization", `Bearer ${adminToken}`);
    expect(adminBookings.status).toBe(200);
    expect(adminBookings.body.data.some((row: { id: string }) => row.id === bookingId)).toBe(true);

    const cancelled = await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${customerToken}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("CANCELLED");
    expect((await EventModel.findById(eventId))?.availableSeats).toBe(20);
    expect((await TicketTypeModel.findById(ticketTypeId))?.availableCount).toBe(20);
    expect((await request(app).get("/api/organizer/bookings").set("Authorization", `Bearer ${organizerToken}`)).body.data.find((row: { id: string }) => row.id === bookingId).status).toBe("CANCELLED");
    expect((await request(app).get(`/api/admin/bookings/${bookingId}`).set("Authorization", `Bearer ${adminToken}`)).body.data.status).toBe("CANCELLED");

    const reportDate = new Date().toISOString().slice(0, 10);
    const dashboard = await request(app).get("/api/admin/dashboard/summary").query({ from: reportDate, to: reportDate }).set("Authorization", `Bearer ${adminToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.period).toBeDefined();
    expect(dashboard.body.data.lifetime).toMatchObject({ totalBookings: 1, confirmedBookings: 0, cancelledBookings: 1, confirmedRevenueMinor: 0 });
    const revenue = await request(app).get("/api/admin/reports/revenue").query({ from: reportDate, to: reportDate }).set("Authorization", `Bearer ${adminToken}`);
    expect(revenue.status).toBe(200);
    expect(JSON.stringify(revenue.body)).not.toContain("25000");

    for (const [path, method] of [["/api/admin/bookings", "get"], ["/api/admin/dashboard/summary", "get"], ["/api/admin/reports/revenue", "get"]] as const) {
      expect((await request(app)[method](path)).status).toBe(401);
      expect((await request(app)[method](path).set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
      expect((await request(app)[method](path).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    }
    expect((await request(app).get(`/api/bookings/${bookingId}`).set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    expect(JSON.stringify([booking.body, adminBookings.body, revenue.body])).not.toMatch(/passwordHash|refreshTokenHash|tokenVersion|resetPasswordToken/i);
    expect(await UserModel.findById(adminId).select("+passwordHash")).toBeDefined();
  }, 90000);
});
