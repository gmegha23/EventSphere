import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { BookingModel } from "../src/models/Booking.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";
import { EventModel } from "../src/models/Event.ts";
import { SeatModel } from "../src/models/Seat.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";
import { VenueModel } from "../src/models/Venue.ts";
import { InventoryUnavailableError, releasePendingBooking, reserveTickets } from "../src/services/inventory.ts";

test("Mongo transaction inventory checks prevent oversell, duplicate seats, and mutable price history", { skip: !process.env.MONGODB_URI }, async () => {
  await connectDatabase();
  const token = new mongoose.Types.ObjectId().toString();
  const user = await UserModel.create({ email: `${token}@eventsphere.test`, passwordHash: "test-only-hash", name: "Mongo Inventory Test" });
  const category = await EventCategoryModel.create({ name: `Test ${token}`, slug: `test-${token}` });
  const venue = await VenueModel.create({ name: `Venue ${token}`, address: "Local test", city: "Test", country: "Test" });
  const event = await EventModel.create({ code: `T-${token.slice(-8)}`, title: "Inventory Integration", description: "Temporary test event", startsAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000), capacity: 4, availableSeats: 3, soldSeats: 1, organizerId: user._id, categoryId: category._id, venueId: venue._id });
  const ticketType = await TicketTypeModel.create({ eventId: event._id, kind: "STANDARD", name: "Historical Standard", priceMinor: 1499, capacity: 2, availableCount: 1, reservedCount: 0, soldCount: 1, salesStart: new Date(Date.now() - 60_000), salesEnd: new Date(Date.now() + 86_400_000) });
  const duplicateSeatTicket = await TicketTypeModel.create({ eventId: event._id, kind: "VIP", name: "Seat Test", priceMinor: 2500, capacity: 2, availableCount: 2, reservedCount: 0, soldCount: 0, salesStart: new Date(Date.now() - 60_000), salesEnd: new Date(Date.now() + 86_400_000) });
  const seat = await SeatModel.create({ eventId: event._id, ticketTypeId: duplicateSeatTicket._id, label: "A-1" });
  try {
    const attempts = await Promise.allSettled([
      reserveTickets({ userId: user._id, eventId: event._id, ticketTypeId: ticketType._id, quantity: 1 }),
      reserveTickets({ userId: user._id, eventId: event._id, ticketTypeId: ticketType._id, quantity: 1 }),
    ]);
    const fulfilled = attempts.filter((attempt) => attempt.status === "fulfilled");
    const rejected = attempts.filter((attempt) => attempt.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0].status === "rejected" && rejected[0].reason instanceof InventoryUnavailableError);
    const booking = fulfilled[0].status === "fulfilled" ? fulfilled[0].value : undefined;
    assert.ok(booking);
    const item = await BookingItemModel.findOne({ bookingId: booking._id });
    assert.equal(item?.unitPriceMinor, 1499);
    assert.equal(item?.ticketName, "Historical Standard");
    await TicketTypeModel.updateOne({ _id: ticketType._id }, { $set: { priceMinor: 2999, name: "Renamed Standard" } });
    const unchangedHistory = await BookingItemModel.findOne({ bookingId: booking._id });
    assert.equal(unchangedHistory?.unitPriceMinor, 1499);
    assert.equal(unchangedHistory?.ticketName, "Historical Standard");
    const inventoryAfterRace = await TicketTypeModel.findById(ticketType._id);
    assert.equal(inventoryAfterRace?.availableCount, 0);
    assert.equal(inventoryAfterRace?.reservedCount, 1);
    const eventAfterRace = await EventModel.findById(event._id);
    assert.equal(eventAfterRace?.availableSeats, 2);
    assert.equal(eventAfterRace?.reservedSeats, 1);
    assert.equal(await releasePendingBooking(booking._id), true);
    const restored = await TicketTypeModel.findById(ticketType._id);
    assert.equal(restored?.availableCount, 1);
    assert.equal(restored?.reservedCount, 0);
    const eventAfterRelease = await EventModel.findById(event._id);
    assert.equal(eventAfterRelease?.availableSeats, 3);
    assert.equal(eventAfterRelease?.reservedSeats, 0);

    const seatBooking = await reserveTickets({ userId: user._id, eventId: event._id, ticketTypeId: duplicateSeatTicket._id, quantity: 1, seatIds: [seat._id] });
    await assert.rejects(reserveTickets({ userId: user._id, eventId: event._id, ticketTypeId: duplicateSeatTicket._id, quantity: 1, seatIds: [seat._id] }), InventoryUnavailableError);
    const seatInventory = await TicketTypeModel.findById(duplicateSeatTicket._id);
    assert.equal(seatInventory?.availableCount, 1, "failed duplicate-seat transaction rolls inventory back");
    assert.equal((await SeatModel.findById(seat._id))?.bookingId?.toString(), seatBooking._id.toString());
    await EventModel.updateOne({ _id: event._id }, { $set: { startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() - 1_800_000) } });
    await assert.rejects(reserveTickets({ userId: user._id, eventId: event._id, ticketTypeId: duplicateSeatTicket._id, quantity: 1 }), InventoryUnavailableError);
  } finally {
    const bookings = await BookingModel.find({ userId: user._id, eventId: event._id }).select("_id");
    await BookingItemModel.deleteMany({ bookingId: { $in: bookings.map(({ _id }) => _id) } });
    await BookingModel.deleteMany({ userId: user._id, eventId: event._id });
    await SeatModel.deleteMany({ eventId: event._id });
    await TicketTypeModel.deleteMany({ eventId: event._id });
    await EventModel.deleteOne({ _id: event._id });
    await VenueModel.deleteOne({ _id: venue._id });
    await EventCategoryModel.deleteOne({ _id: category._id });
    await UserModel.deleteOne({ _id: user._id });
    await disconnectDatabase();
  }
});
