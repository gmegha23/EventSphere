import { Types } from "mongoose";
import type { RequestHandler } from "express";
import { EventModel } from "../models/Event.ts";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { CheckInModel } from "../models/CheckIn.ts";
import { cancelConfirmedBooking, createConfirmedBooking, InventoryUnavailableError, BookingCancellationError } from "../services/inventory.ts";
import { createBookingSchema } from "../validators/bookingValidators.ts";
import { HttpError } from "../utils/httpError.ts";

export const createBooking: RequestHandler = async (req, res, next) => {
  try {
    const input = createBookingSchema.parse(req.body);
    const eventId = new Types.ObjectId(input.eventId);
    const eligible = await EventModel.findOne({
      _id: eventId, status: { $in: ["APPROVED", "PUBLISHED"] }, approvalStatus: "APPROVED",
      publicationStatus: "PUBLISHED", startsAt: { $gt: new Date() },
    }).populate("venueId", "name address city country timezone");
    if (!eligible) throw new HttpError(404, "Event not found or not available for booking");
    if (eligible.availableSeats < input.ticketQuantity) throw new HttpError(409, "Not enough seats are available for this event");

    const outcome = await createConfirmedBooking({ userId: new Types.ObjectId(req.authUser!.id), eventId, quantity: input.ticketQuantity });
    const venue = eligible.venueId as unknown as { name?: string; address?: string; city?: string; country?: string };
    const booking = outcome.booking as typeof outcome.booking & { createdAt?: Date };
    res.status(201).json({
      data: {
        id: booking._id.toString(), reference: booking.reference, status: booking.status,
        ticketQuantity: outcome.item.quantity, totalPriceMinor: booking.totalMinor, totalPrice: booking.totalMinor / 100,
        ticketToken: outcome.ticketToken,
        currency: booking.currency, bookedAt: booking.createdAt ?? new Date(),
        event: { id: eligible._id.toString(), title: eligible.title, bannerUrl: eligible.bannerUrl ?? "", startsAt: eligible.startsAt,
          venue: { name: venue?.name ?? "", address: venue?.address ?? "", city: venue?.city ?? "", country: venue?.country ?? "" } },
      },
    });
  } catch (error) {
    if (error instanceof InventoryUnavailableError) return next(new HttpError(409, error.message));
    if (error instanceof RangeError) return next(new HttpError(400, error.message));
    return next(error);
  }
};

type PopulatedEvent = {
  _id: Types.ObjectId; title: string; description: string; bannerUrl?: string; startsAt: Date; endsAt: Date;
  categoryId?: { name?: string } | Types.ObjectId;
  venueId?: { name?: string; address?: string; city?: string; country?: string } | Types.ObjectId;
};

function bookingEventDto(value: unknown) {
  if (!value || typeof value !== "object" || !("_id" in value)) return null;
  const event = value as PopulatedEvent;
  const category = event.categoryId as { name?: string } | undefined;
  const venue = event.venueId as { name?: string; address?: string; city?: string; country?: string } | undefined;
  return {
    id: event._id.toString(), title: event.title, description: event.description, bannerUrl: event.bannerUrl ?? "",
    startsAt: event.startsAt, endsAt: event.endsAt, category: category?.name ?? "",
    venue: { name: venue?.name ?? "", address: venue?.address ?? "", city: venue?.city ?? "", country: venue?.country ?? "" },
  };
}

function bookingDto(booking: Record<string, any>, items: Array<Record<string, any>>, ticketStatus?: string) {
  return {
    id: booking._id.toString(), reference: booking.reference, status: booking.status,
    ...(ticketStatus ? { ticketStatus } : {}),
    subtotalMinor: booking.subtotalMinor, discountMinor: booking.discountMinor, taxMinor: booking.taxMinor,
    totalMinor: booking.totalMinor, totalPrice: booking.totalMinor / 100, currency: booking.currency,
    bookedAt: booking.createdAt, event: bookingEventDto(booking.eventId),
    tickets: items.map((item) => ({ id: item._id.toString(), ticketName: item.ticketName, quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor, totalPriceMinor: item.totalPriceMinor, currency: item.currency,
      seatId: item.seatId?.toString() ?? null })),
  };
}

const bookingPopulate = [
  { path: "eventId", select: "title description bannerUrl startsAt endsAt categoryId venueId", populate: [
    { path: "categoryId", select: "name" }, { path: "venueId", select: "name address city country" },
  ] },
];

export const listMyBookings: RequestHandler = async (req, res, next) => {
  try {
    const bookings = await BookingModel.find({ userId: req.authUser!.id }).sort({ createdAt: -1, _id: -1 }).populate(bookingPopulate).lean();
    const ids = bookings.map((booking) => booking._id);
    const items = await BookingItemModel.find({ bookingId: { $in: ids } }).sort({ createdAt: 1, _id: 1 }).lean();
    const checkins = await CheckInModel.find({ bookingId: { $in: ids }, tokenHash: { $exists: true } }).select("bookingId status").lean();
    const ticketStatusByBooking = new Map(checkins.map((item) => [item.bookingId.toString(), item.status]));
    const byBooking = new Map<string, Array<Record<string, any>>>();
    for (const item of items) {
      const key = item.bookingId.toString();
      byBooking.set(key, [...(byBooking.get(key) ?? []), item as unknown as Record<string, any>]);
    }
    res.json({ data: bookings.map((booking) => bookingDto(booking as unknown as Record<string, any>, byBooking.get(booking._id.toString()) ?? [], ticketStatusByBooking.get(booking._id.toString()))) });
  } catch (error) { next(error); }
};

export const getMyBooking: RequestHandler = async (req, res, next) => {
  try {
    const bookingId = req.params.bookingId;
    if (typeof bookingId !== "string" || !Types.ObjectId.isValid(bookingId)) throw new HttpError(404, "Booking not found");
    const booking = await BookingModel.findOne({ _id: bookingId, userId: req.authUser!.id }).populate(bookingPopulate).lean();
    if (!booking) throw new HttpError(404, "Booking not found");
    const items = await BookingItemModel.find({ bookingId: booking._id }).sort({ createdAt: 1, _id: 1 }).lean();
    const checkin = await CheckInModel.findOne({ bookingId: booking._id, tokenHash: { $exists: true } }).select("status").lean();
    res.json({ data: bookingDto(booking as unknown as Record<string, any>, items as unknown as Array<Record<string, any>>, checkin?.status) });
  } catch (error) { next(error); }
};

export const cancelBooking: RequestHandler = async (req, res, next) => {
  try {
    const bookingId = req.params.bookingId;
    if (typeof bookingId !== "string" || !Types.ObjectId.isValid(bookingId)) throw new HttpError(404, "Booking not found");
    const result = await cancelConfirmedBooking(new Types.ObjectId(bookingId), new Types.ObjectId(req.authUser!.id));
    res.json({ data: result });
  } catch (error) {
    if (error instanceof BookingCancellationError) return next(new HttpError(error.status, error.message));
    return next(error);
  }
};
