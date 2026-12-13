import { Types } from "mongoose";
import type { RequestHandler } from "express";
import { z } from "zod";
import { BookingItemModel } from "../models/BookingItem.ts";
import { BookingModel } from "../models/Booking.ts";
import { CheckInModel } from "../models/CheckIn.ts";
import { EventModel } from "../models/Event.ts";
import { UserModel } from "../models/User.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { HttpError } from "../utils/httpError.ts";
import { decryptQrTicketToken, qrTicketTokenHash } from "../utils/qrTicket.ts";

export const verifyTicketSchema = z.object({ token: z.string().min(32).max(128).regex(/^[A-Za-z0-9_-]+$/) }).strict();

export const getMyTicket: RequestHandler = async (req, res) => {
  const bookingId = req.params.bookingId;
  if (typeof bookingId !== "string" || !Types.ObjectId.isValid(bookingId)) throw new HttpError(404, "Booking not found");
  const booking = await BookingModel.findOne({ _id: bookingId, userId: req.authUser!.id }).populate({ path: "eventId", select: "title startsAt endsAt publicationStatus venueId", populate: { path: "venueId", select: "name address city country" } }).lean();
  if (!booking) throw new HttpError(404, "Booking not found");
  const ticket = await CheckInModel.findOne({ bookingId: booking._id, tokenHash: { $exists: true } }).select("+tokenCiphertext +tokenIv +tokenAuthTag").lean();
  const event = booking.eventId as unknown as { _id: Types.ObjectId; title: string; startsAt: Date; endsAt: Date; publicationStatus: string; venueId?: { name?: string; address?: string; city?: string; country?: string } } | null;
  const items = await BookingItemModel.find({ bookingId: booking._id }).select("ticketName quantity unitPriceMinor totalPriceMinor currency").lean();
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const canDecrypt = Boolean(ticket?.tokenCiphertext && ticket.tokenIv && ticket.tokenAuthTag);
  const ticketActive = booking.status === "CONFIRMED" && ticket?.status !== "REVOKED";
  const status = booking.status === "CANCELLED" || ticket?.status === "REVOKED" ? "CANCELLED" : ticket?.status === "CHECKED_IN" ? "CHECKED_IN" : ticket && canDecrypt && ticketActive ? "VALID" : "UNAVAILABLE";
  res.json({ data: {
    available: Boolean(ticket && canDecrypt && ticketActive), status,
    ...(ticket && ticketActive && canDecrypt ? { token: decryptQrTicketToken(ticket as { tokenCiphertext: string; tokenIv: string; tokenAuthTag: string }) } : {}),
    booking: { id: booking._id.toString(), reference: booking.reference, status: booking.status, ticketQuantity: quantity, totalMinor: booking.totalMinor, currency: booking.currency, bookedAt: (booking as typeof booking & { createdAt?: Date }).createdAt },
    event: event ? { id: event._id.toString(), title: event.title, startsAt: event.startsAt, endsAt: event.endsAt, venue: event.venueId ?? null } : null,
    checkedAt: ticket?.checkedAt ?? null,
  } });
};

export const verifyOrganizerTicket: RequestHandler = async (req, res) => {
  const { token } = verifyTicketSchema.parse(req.body);
  const ticket = await CheckInModel.findOne({ tokenHash: qrTicketTokenHash(token) }).select("+tokenHash");
  if (!ticket) throw new HttpError(404, "INVALID_TICKET");
  const booking = await BookingModel.findById(ticket.bookingId).select("reference status eventId userId totalMinor currency").lean();
  if (!booking) throw new HttpError(404, "INVALID_TICKET");
  if (booking.status === "CANCELLED" || ticket.status === "REVOKED") throw new HttpError(409, "CANCELLED");
  const event = await EventModel.findById(booking.eventId).populate("venueId", "name address city country").lean();
  if (!event || event.publicationStatus !== "PUBLISHED" || event.status !== "PUBLISHED") throw new HttpError(409, "INVALID_TICKET");
  if (event.organizerId.toString() !== req.authUser!.id) throw new HttpError(403, "UNAUTHORIZED_EVENT");
  if (booking.status !== "CONFIRMED") throw new HttpError(409, "INVALID_TICKET");
  if (ticket.status === "CHECKED_IN") throw new HttpError(409, "ALREADY_CHECKED_IN");
  if (event.startsAt.getTime() <= Date.now()) throw new HttpError(409, "EVENT_STARTED");
  const checkedAt = new Date();
  const checked = await CheckInModel.findOneAndUpdate(
    { _id: ticket._id, status: "VALID" },
    { $set: { status: "CHECKED_IN", staffUserId: new Types.ObjectId(req.authUser!.id), checkedAt } },
    { returnDocument: "after" },
  );
  if (!checked) {
    const current = await CheckInModel.findById(ticket._id).select("status").lean();
    throw new HttpError(409, current?.status === "REVOKED" ? "CANCELLED" : "ALREADY_CHECKED_IN");
  }
  const [customer, profile, items] = await Promise.all([
    UserModel.findById(booking.userId).select("name email").lean(),
    OrganizerProfileModel.findOne({ userId: event.organizerId }).select("organizationName displayName").lean(),
    BookingItemModel.find({ bookingId: booking._id }).select("quantity").lean(),
  ]);
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const venue = event.venueId as unknown as { name?: string; address?: string; city?: string; country?: string } | null;
  res.json({ data: {
    result: "VALID", status: "CHECKED_IN", checkedAt,
    booking: { id: booking._id.toString(), reference: booking.reference, ticketQuantity: quantity, totalMinor: booking.totalMinor, currency: booking.currency },
    customer: { name: customer?.name ?? "Customer", email: customer?.email ?? "" },
    event: { id: event._id.toString(), title: event.title, startsAt: event.startsAt, venue: venue ? { name: venue.name ?? "", address: venue.address ?? "", city: venue.city ?? "", country: venue.country ?? "" } : null },
    organizer: { organizationName: profile?.organizationName ?? profile?.displayName ?? "" },
  } });
};

export async function organizerTicketSummary(ownerId: string) {
  const events = await EventModel.find({ organizerId: ownerId }).select("_id").lean();
  const eventIds = events.map((event) => event._id);
  if (!eventIds.length) return { totalTicketsSold: 0, totalBookings: 0, ticketsCheckedIn: 0, ticketsNotCheckedIn: 0, cancelledBookings: 0 };
  const [summary] = await BookingModel.aggregate([
    { $match: { eventId: { $in: eventIds } } },
    { $lookup: { from: BookingItemModel.collection.name, localField: "_id", foreignField: "bookingId", as: "items" } },
    { $lookup: { from: CheckInModel.collection.name, localField: "_id", foreignField: "bookingId", as: "checkin" } },
    { $addFields: { quantity: { $sum: "$items.quantity" }, checkInStatus: { $arrayElemAt: ["$checkin.status", 0] } } },
    { $group: { _id: null, totalBookings: { $sum: 1 }, cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } }, totalTicketsSold: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$quantity", 0] } }, ticketsCheckedIn: { $sum: { $cond: [{ $eq: ["$checkInStatus", "CHECKED_IN"] }, "$quantity", 0] } }, ticketsNotCheckedIn: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "CONFIRMED"] }, { $ne: ["$checkInStatus", "CHECKED_IN"] }] }, "$quantity", 0] } } } },
    { $project: { _id: 0 } },
  ]);
  return summary ?? { totalTicketsSold: 0, totalBookings: 0, ticketsCheckedIn: 0, ticketsNotCheckedIn: 0, cancelledBookings: 0 };
}

export async function organizerCheckInHistory(ownerId: string, query: { q?: string; page: number; limit: number }) {
  const events = await EventModel.find({ organizerId: ownerId }).select("_id").lean();
  const eventIds = events.map((event) => event._id);
  if (!eventIds.length) return { data: [], pagination: { page: query.page, limit: query.limit, total: 0, pages: 0 } };
  const filter: Record<string, any> = { eventId: { $in: eventIds }, status: "CONFIRMED" };
  if (query.q?.trim()) {
    const safe = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(safe, "i");
    const customers = await UserModel.find({ role: "CUSTOMER", $or: [{ name: pattern }, { email: pattern }] }).select("_id").lean();
    const matchingEvents = await EventModel.find({ _id: { $in: eventIds }, title: pattern }).select("_id").lean();
    const searchTerms: Record<string, unknown>[] = [{ reference: pattern }];
    if (customers.length) searchTerms.push({ userId: { $in: customers.map((user) => user._id) } });
    if (matchingEvents.length) searchTerms.push({ eventId: { $in: matchingEvents.map((event) => event._id) } });
    if (Types.ObjectId.isValid(query.q)) searchTerms.push({ _id: new Types.ObjectId(query.q) });
    filter.$or = searchTerms;
  }
  const matchingIds = (await CheckInModel.find({ status: "CHECKED_IN" }).select("bookingId checkedAt staffUserId").sort({ checkedAt: -1 }).lean()).map((item) => item.bookingId);
  const historyFilter = { ...filter, _id: { $in: matchingIds } };
  const [total, bookings] = await Promise.all([
    BookingModel.countDocuments(historyFilter),
    BookingModel.find(historyFilter).sort({ updatedAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).populate([{ path: "userId", select: "name email" }, { path: "eventId", select: "title" }]).lean(),
  ]);
  const bookingIds = bookings.map((booking) => booking._id);
  const [items, checkins] = await Promise.all([
    BookingItemModel.aggregate([{ $match: { bookingId: { $in: bookingIds } } }, { $group: { _id: "$bookingId", quantity: { $sum: "$quantity" } } }]),
    CheckInModel.find({ bookingId: { $in: bookingIds } }).select("bookingId checkedAt staffUserId").lean(),
  ]);
  const quantityById = new Map(items.map((item) => [item._id.toString(), item.quantity]));
  const checkinById = new Map(checkins.map((item) => [item.bookingId.toString(), item]));
  return {
    data: bookings.map((booking) => {
      const customer = booking.userId as unknown as { name?: string; email?: string } | null;
      const event = booking.eventId as unknown as { title?: string } | null;
      const checkin = checkinById.get(booking._id.toString());
      return { id: booking._id.toString(), reference: booking.reference, customer: { name: customer?.name ?? "Customer", email: customer?.email ?? "" }, event: { title: event?.title ?? "Event unavailable" }, ticketQuantity: quantityById.get(booking._id.toString()) ?? 0, checkedAt: checkin?.checkedAt ?? null, checkedInBy: checkin?.staffUserId?.toString() ?? null };
    }),
    pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
  };
}
