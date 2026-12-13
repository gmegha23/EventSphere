import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import * as models from "../src/models/index.ts";
import { BookingItemModel } from "../src/models/BookingItem.ts";
import { EventModel } from "../src/models/Event.ts";
import { TicketTypeModel } from "../src/models/TicketType.ts";
import { UserModel } from "../src/models/User.ts";

const allModels = Object.values(models);

test("registers exactly the 18 EventSphere Mongoose models", () => {
  assert.equal(allModels.length, 18);
  for (const model of allModels) {
    assert.ok(model.modelName);
    assert.equal(model.schema.options.timestamps, true, `${model.modelName} should have timestamps`);
  }
});

test("models define required ObjectId references and stable unique indexes", () => {
  assert.equal(UserModel.schema.path("email").isRequired, true);
  assert.equal(TicketTypeModel.schema.path("eventId").options.ref, "Event");
  assert.equal(BookingItemModel.schema.path("ticketTypeId").options.ref, "TicketType");
  const uniqueEmail = UserModel.schema.indexes().some(([keys, options]) => keys.email === 1 && options.unique === true);
  const uniqueSeatLabel = models.SeatModel.schema.indexes().some(([keys, options]) => keys.eventId === 1 && keys.label === 1 && options.unique === true);
  assert.equal(uniqueEmail, true);
  assert.equal(uniqueSeatLabel, true);
});

test("BookingItem preserves historical ticket name and price independently of TicketType", async () => {
  const [bookingId, ticketTypeId, seatId] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  const item = new BookingItemModel({ bookingId, ticketTypeId, seatId, ticketName: "Early Bird", unitPriceMinor: 1250, quantity: 2, totalPriceMinor: 2500, currency: "INR" });
  await item.validate();
  assert.equal(item.ticketName, "Early Bird");
  assert.equal(item.unitPriceMinor, 1250);
  assert.equal(item.totalPriceMinor, 2500);
  assert.ok(item.toObject().bookingId instanceof mongoose.Types.ObjectId);
});

test("rejects invalid historical prices, quantities, and ticket enums", async () => {
  const invalid = new BookingItemModel({ bookingId: new mongoose.Types.ObjectId(), ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Standard", unitPriceMinor: -1, quantity: 0, totalPriceMinor: -1 });
  await assert.rejects(invalid.validate(), (error: unknown) => {
    assert.ok(error instanceof mongoose.Error.ValidationError);
    assert.ok(error.errors.unitPriceMinor);
    assert.ok(error.errors.quantity);
    assert.ok(error.errors.totalPriceMinor);
    return true;
  });
  const ticketType = new TicketTypeModel({ eventId: new mongoose.Types.ObjectId(), kind: "INVALID", name: "X", priceMinor: 1, capacity: 1, availableCount: 1, salesStart: new Date(), salesEnd: new Date() });
  await assert.rejects(ticketType.validate(), (error: unknown) => error instanceof mongoose.Error.ValidationError && Boolean(error.errors.kind));
});
test("rejects a BookingItem total that does not match its historical unit price and quantity", async () => {
  const item = new BookingItemModel({ bookingId: new mongoose.Types.ObjectId(), ticketTypeId: new mongoose.Types.ObjectId(), ticketName: "Standard", unitPriceMinor: 1000, quantity: 2, totalPriceMinor: 1999 });
  await assert.rejects(item.validate(), (error: unknown) => error instanceof mongoose.Error.ValidationError && Boolean(error.errors.totalPriceMinor));
});

test("Event validates aggregate available, reserved, and sold capacity counters", async () => {
  const event = new EventModel({
    code: "CAPACITY-VALIDATION", title: "Capacity", description: "Test", startsAt: new Date(Date.now() + 60_000), endsAt: new Date(Date.now() + 120_000),
    capacity: 5, availableSeats: 6, reservedSeats: 3, soldSeats: 3,
    organizerId: new mongoose.Types.ObjectId(), categoryId: new mongoose.Types.ObjectId(), venueId: new mongoose.Types.ObjectId(),
  });
  await assert.rejects(event.validate(), (error: unknown) => error instanceof mongoose.Error.ValidationError && Boolean(error.errors.availableSeats) && Boolean(error.errors.capacity));
});
