import mongoose, { Types } from "mongoose";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { EventModel } from "../models/Event.ts";
import { SeatModel } from "../models/Seat.ts";
import { TicketTypeModel } from "../models/TicketType.ts";
import { CheckInModel } from "../models/CheckIn.ts";
import { createQrTicketToken } from "../utils/qrTicket.ts";

export class InventoryUnavailableError extends Error {
  constructor(message = "Requested ticket inventory is no longer available") { super(message); this.name = "InventoryUnavailableError"; }
}
export class BookingCancellationError extends Error {
  constructor(public readonly status: 404 | 409, message: string) { super(message); this.name = "BookingCancellationError"; }
}

export interface ReserveTicketsInput {
  userId: Types.ObjectId;
  eventId: Types.ObjectId;
  ticketTypeId: Types.ObjectId;
  quantity: number;
  seatIds?: Types.ObjectId[];
  holdExpiresAt?: Date;
}

export interface ConfirmTicketsInput { userId: Types.ObjectId; eventId: Types.ObjectId; quantity: number; }

/** Confirms a no-payment booking and sells its inventory atomically. */
export async function createConfirmedBooking(input: ConfirmTicketsInput) {
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1) throw new RangeError("quantity must be a positive integer");
  const session = await mongoose.startSession();
  try {
    let result: { booking: InstanceType<typeof BookingModel>; item: InstanceType<typeof BookingItemModel>; ticketName: string; ticketToken: string } | undefined;
    await session.withTransaction(async () => {
      const now = new Date();
      const event = await EventModel.findOne({
        _id: input.eventId, status: { $in: ["APPROVED", "PUBLISHED"] }, approvalStatus: "APPROVED",
        publicationStatus: "PUBLISHED", startsAt: { $gt: now }, availableSeats: { $gte: input.quantity },
      }).session(session);
      if (!event) throw new InventoryUnavailableError("This event is unavailable or does not have enough seats");
      const ticketType = await TicketTypeModel.findOne({
        eventId: event._id, availableCount: { $gte: input.quantity }, salesStart: { $lte: now }, salesEnd: { $gt: now },
      }).sort({ priceMinor: 1, createdAt: 1 }).session(session);
      if (!ticketType) throw new InventoryUnavailableError("No ticket type has enough available inventory");
      const totalMinor = ticketType.priceMinor * input.quantity;
      if (!Number.isSafeInteger(totalMinor)) throw new RangeError("booking total exceeds the supported integer range");

      const updatedEvent = await EventModel.findOneAndUpdate(
        { _id: event._id, status: { $in: ["APPROVED", "PUBLISHED"] }, approvalStatus: "APPROVED", publicationStatus: "PUBLISHED", startsAt: { $gt: now }, availableSeats: { $gte: input.quantity } },
        { $inc: { availableSeats: -input.quantity, soldSeats: input.quantity } }, { returnDocument: "after", session },
      );
      const updatedTicket = await TicketTypeModel.findOneAndUpdate(
        { _id: ticketType._id, availableCount: { $gte: input.quantity }, salesStart: { $lte: now }, salesEnd: { $gt: now } },
        { $inc: { availableCount: -input.quantity, soldCount: input.quantity } }, { returnDocument: "after", session },
      );
      if (!updatedEvent || !updatedTicket) throw new InventoryUnavailableError();

      const [booking] = await BookingModel.create([{
        reference: `ES-${new Types.ObjectId().toString().toUpperCase()}`, userId: input.userId, eventId: event._id,
        status: "CONFIRMED", subtotalMinor: totalMinor, discountMinor: 0, taxMinor: 0, totalMinor, currency: ticketType.currency,
      }], { session });
      const [item] = await BookingItemModel.create([{
        bookingId: booking._id, ticketTypeId: ticketType._id, ticketName: ticketType.name,
        unitPriceMinor: ticketType.priceMinor, quantity: input.quantity, totalPriceMinor: totalMinor, currency: ticketType.currency,
      }], { session });
      const qrTicket = createQrTicketToken();
      await CheckInModel.create([{
        bookingId: booking._id, status: "VALID", tokenHash: qrTicket.tokenHash,
        tokenCiphertext: qrTicket.tokenCiphertext, tokenIv: qrTicket.tokenIv, tokenAuthTag: qrTicket.tokenAuthTag,
      }], { session });
      result = { booking, item, ticketName: ticketType.name, ticketToken: qrTicket.token };
    }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    if (!result) throw new Error("Booking transaction completed without a booking result");
    return result;
  } catch (error) {
    if (error instanceof Error && /Transaction numbers are only allowed|does not support retryable writes|replica set/i.test(error.message)) {
      throw new Error("Booking transaction failed: MongoDB transactions require a replica set. Configure Atlas or a local MongoDB replica set.", { cause: error });
    }
    throw error;
  } finally { await session.endSession(); }
}

/** Cancels a confirmed customer booking and restores every sold counter atomically. */
export async function cancelConfirmedBooking(bookingId: Types.ObjectId, userId: Types.ObjectId) {
  const session = await mongoose.startSession();
  try {
    let result: { id: string; status: string; quantity: number } | undefined;
    await session.withTransaction(async () => {
      const booking = await BookingModel.findOne({ _id: bookingId, userId }).session(session);
      if (!booking) throw new BookingCancellationError(404, "Booking not found");
      if (booking.status !== "CONFIRMED") throw new BookingCancellationError(409, "Only confirmed bookings can be cancelled");
      const ticket = await CheckInModel.findOne({ bookingId: booking._id }).session(session);
      if (ticket?.status === "CHECKED_IN") throw new BookingCancellationError(409, "A checked-in booking cannot be cancelled");

      const event = await EventModel.findById(booking.eventId).session(session);
      if (!event) throw new BookingCancellationError(409, "The event inventory is unavailable");
      if (event.startsAt.getTime() <= Date.now()) throw new BookingCancellationError(409, "This booking can no longer be cancelled because the event has started");

      const items = await BookingItemModel.find({ bookingId: booking._id }).session(session);
      const quantity = items.reduce((total, item) => total + item.quantity, 0);
      if (!items.length || !Number.isSafeInteger(quantity) || quantity < 1) throw new BookingCancellationError(409, "Booking ticket inventory is unavailable");

      const cancelled = await BookingModel.findOneAndUpdate(
        { _id: booking._id, userId, status: "CONFIRMED" }, { $set: { status: "CANCELLED" } }, { returnDocument: "after", session },
      );
      if (!cancelled) throw new BookingCancellationError(409, "This booking has already been cancelled");
      if (ticket) {
        const revoked = await CheckInModel.updateOne({ _id: ticket._id, status: "VALID" }, { $set: { status: "REVOKED", revokedAt: new Date() } }, { session });
        if (revoked.modifiedCount !== 1) throw new BookingCancellationError(409, "Ticket check-in state changed; please retry cancellation");
      }

      for (const item of items) {
        const ticketType = await TicketTypeModel.findOne({ _id: item.ticketTypeId, eventId: booking.eventId }).session(session);
        if (!ticketType || ticketType.soldCount < item.quantity || ticketType.availableCount + item.quantity > ticketType.capacity) {
          throw new BookingCancellationError(409, "Ticket inventory counters are inconsistent; cancellation was not applied");
        }
        const restoredTicket = await TicketTypeModel.updateOne(
          { _id: ticketType._id, eventId: booking.eventId, soldCount: { $gte: item.quantity }, availableCount: ticketType.availableCount },
          { $inc: { availableCount: item.quantity, soldCount: -item.quantity } }, { session },
        );
        if (restoredTicket.modifiedCount !== 1) throw new BookingCancellationError(409, "Ticket inventory changed; please retry cancellation");
        if (item.seatId) {
          const restoredSeat = await SeatModel.updateOne(
            { _id: item.seatId, eventId: booking.eventId, ticketTypeId: item.ticketTypeId, bookingId: booking._id, status: "BOOKED" },
            { $set: { status: "AVAILABLE" }, $unset: { bookingId: 1, holdExpiresAt: 1 } }, { session },
          );
          if (restoredSeat.modifiedCount !== 1) throw new BookingCancellationError(409, "Seat inventory changed; cancellation was not applied");
        }
      }

      const restoredEvent = await EventModel.updateOne(
        { _id: event._id, soldSeats: { $gte: quantity }, availableSeats: event.availableSeats, $expr: { $lte: [{ $add: ["$availableSeats", quantity] }, "$capacity"] } },
        { $inc: { availableSeats: quantity, soldSeats: -quantity } }, { session },
      );
      if (restoredEvent.modifiedCount !== 1) throw new BookingCancellationError(409, "Event inventory counters are inconsistent; cancellation was not applied");
      result = { id: booking._id.toString(), status: "CANCELLED", quantity };
    }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    if (!result) throw new Error("Booking cancellation transaction completed without a result");
    return result;
  } catch (error) {
    if (error instanceof Error && /Transaction numbers are only allowed|does not support retryable writes|replica set/i.test(error.message)) {
      throw new Error("Booking cancellation requires MongoDB transactions; configure Atlas or a local MongoDB replica set.", { cause: error });
    }
    throw error;
  } finally { await session.endSession(); }
}

/** Uses a MongoDB transaction. Transactions require Atlas or a local replica set; standalone mongod does not support them. */
export async function reserveTickets(input: ReserveTicketsInput) {
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1) throw new RangeError("quantity must be a positive integer");
  if (input.seatIds && input.seatIds.length !== input.quantity) throw new RangeError("quantity must match the number of selected seats");

  const session = await mongoose.startSession();
  try {
    let result: InstanceType<typeof BookingModel> | undefined;
    await session.withTransaction(async () => {
      const event = await EventModel.findOneAndUpdate(
        { _id: input.eventId, startsAt: { $gt: new Date() }, availableSeats: { $gte: input.quantity } },
        { $inc: { availableSeats: -input.quantity, reservedSeats: input.quantity } },
        { returnDocument: "after", session },
      );
      if (!event) throw new InventoryUnavailableError("The event is in the past or no longer has enough seats");
      const ticketType = await TicketTypeModel.findOneAndUpdate(
        { _id: input.ticketTypeId, eventId: input.eventId, availableCount: { $gte: input.quantity } },
        { $inc: { availableCount: -input.quantity, reservedCount: input.quantity } },
        { returnDocument: "after", session },
      );
      if (!ticketType) throw new InventoryUnavailableError();

      const subtotalMinor = ticketType.priceMinor * input.quantity;
      if (!Number.isSafeInteger(subtotalMinor)) throw new RangeError("booking total exceeds the supported integer range");
      const [booking] = await BookingModel.create([{
        reference: `ES-${new Types.ObjectId().toString().toUpperCase()}`,
        userId: input.userId,
        eventId: input.eventId,
        status: "PENDING",
        subtotalMinor,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: subtotalMinor,
        currency: ticketType.currency,
        holdExpiresAt: input.holdExpiresAt,
      }], { session });

      let seatIds: Types.ObjectId[] = [];
      if (input.seatIds) {
        const hold = await SeatModel.updateMany(
          { _id: { $in: input.seatIds }, eventId: input.eventId, ticketTypeId: input.ticketTypeId, status: "AVAILABLE" },
          { $set: { status: "HELD", bookingId: booking._id, holdExpiresAt: input.holdExpiresAt } },
          { session },
        );
        if (hold.matchedCount !== input.quantity) throw new InventoryUnavailableError("One or more selected seats are no longer available");
        seatIds = input.seatIds;
      }

      await BookingItemModel.create(seatIds.length
        ? seatIds.map((seatId) => ({ bookingId: booking._id, ticketTypeId: ticketType._id, seatId, ticketName: ticketType.name, unitPriceMinor: ticketType.priceMinor, quantity: 1, totalPriceMinor: ticketType.priceMinor, currency: ticketType.currency }))
        : [{ bookingId: booking._id, ticketTypeId: ticketType._id, ticketName: ticketType.name, unitPriceMinor: ticketType.priceMinor, quantity: input.quantity, totalPriceMinor: subtotalMinor, currency: ticketType.currency }], { session });
      result = booking;
    }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    if (!result) throw new Error("Booking transaction completed without a booking result");
    return result;
  } catch (error) {
    if (error instanceof Error && /Transaction numbers are only allowed|does not support retryable writes|replica set/i.test(error.message)) {
      throw new Error("Booking transaction failed: MongoDB transactions require a replica set. Configure Atlas or start local MongoDB as a replica set.", { cause: error });
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/** Releases an unconfirmed reservation and restores counters atomically. */
export async function releasePendingBooking(bookingId: Types.ObjectId) {
  const session = await mongoose.startSession();
  try {
    let released = false;
    await session.withTransaction(async () => {
      const booking = await BookingModel.findOneAndUpdate({ _id: bookingId, status: "PENDING" }, { $set: { status: "CANCELLED" } }, { returnDocument: "after", session });
      if (!booking) return;
      const items = await BookingItemModel.find({ bookingId }, null, { session });
      for (const item of items) {
        const restored = await TicketTypeModel.updateOne(
          { _id: item.ticketTypeId, reservedCount: { $gte: item.quantity } },
          { $inc: { availableCount: item.quantity, reservedCount: -item.quantity } },
          { session },
        );
        if (restored.modifiedCount !== 1) throw new Error("Inventory counters are inconsistent; transaction rolled back");
      }
      await SeatModel.updateMany({ bookingId, status: "HELD" }, { $set: { status: "AVAILABLE" }, $unset: { bookingId: 1, holdExpiresAt: 1 } }, { session });
      const eventRestore = await EventModel.updateOne(
        { _id: booking.eventId, reservedSeats: { $gte: items.reduce((sum, item) => sum + item.quantity, 0) } },
        { $inc: { availableSeats: items.reduce((sum, item) => sum + item.quantity, 0), reservedSeats: -items.reduce((sum, item) => sum + item.quantity, 0) } },
        { session },
      );
      if (eventRestore.modifiedCount !== 1) throw new Error("Event inventory counters are inconsistent; transaction rolled back");
      released = true;
    }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    return released;
  } finally {
    await session.endSession();
  }
}
