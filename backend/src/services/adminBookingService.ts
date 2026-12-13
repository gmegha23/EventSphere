import { Types } from "mongoose";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { EventModel } from "../models/Event.ts";
import { EventCategoryModel } from "../models/EventCategory.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { UserModel } from "../models/User.ts";
import { HttpError } from "../utils/httpError.ts";
import type { AdminBookingListQuery } from "../validators/adminBookingValidators.ts";

function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function objectIdString(value: unknown) { return value instanceof Types.ObjectId ? value.toString() : ""; }

const bookingPopulation = [
  { path: "userId", select: "name email role" },
  { path: "eventId", select: "code title startsAt endsAt organizerId venueId", populate: [
    { path: "organizerId", select: "name email role" },
    { path: "venueId", select: "name address city country" },
  ] },
];

export class AdminBookingService {
  async summary() {
    const [row] = await BookingModel.aggregate([
      { $group: {
        _id: null,
        totalBookings: { $sum: 1 },
        confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
        cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
      } },
    ]);
    return {
      totalBookings: row?.totalBookings ?? 0,
      confirmedBookings: row?.confirmedBookings ?? 0,
      cancelledBookings: row?.cancelledBookings ?? 0,
      confirmedRevenueMinor: row?.confirmedRevenueMinor ?? 0,
    };
  }

  async dashboardAnalytics(from: Date, toExclusive: Date, includeRevenueBreakdowns = false) {
    const [lifetime, [facets]] = await Promise.all([
      this.summary(),
      BookingModel.aggregate([
        { $match: { createdAt: { $gte: from, $lt: toExclusive } } },
        { $facet: {
          periodSummary: [{ $group: {
            _id: null,
            totalBookings: { $sum: 1 },
            confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
            cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
            confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
          } }],
          monthlyBookings: [
            { $group: {
              _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
              totalBookings: { $sum: 1 },
              confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
              cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
              confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
            } },
            { $sort: { "_id.year": 1, "_id.month": 1 } },
            { $project: { _id: 0, month: { $dateFromParts: { year: "$_id.year", month: "$_id.month", day: 1 } }, totalBookings: 1, confirmedBookings: 1, cancelledBookings: 1, confirmedRevenueMinor: 1 } },
          ],
          bookingStatusDistribution: [
            { $group: { _id: "$status", bookings: { $sum: 1 } } },
            { $sort: { bookings: -1, _id: 1 } },
            { $project: { _id: 0, status: "$_id", bookings: 1 } },
          ],
          eventCategoryDistribution: [
            { $lookup: { from: EventModel.collection.name, localField: "eventId", foreignField: "_id", as: "event" } },
            { $unwind: "$event" },
            { $lookup: { from: EventCategoryModel.collection.name, localField: "event.categoryId", foreignField: "_id", as: "category" } },
            { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
            { $group: { _id: { $ifNull: ["$category.name", "Uncategorized"] }, bookings: { $sum: 1 } } },
            { $sort: { bookings: -1, _id: 1 } },
            { $project: { _id: 0, category: "$_id", bookings: 1 } },
          ],
          topEventsByTickets: [
            { $match: { status: "CONFIRMED" } },
            { $lookup: { from: BookingItemModel.collection.name, localField: "_id", foreignField: "bookingId", as: "items" } },
            { $addFields: { ticketQuantity: { $sum: "$items.quantity" } } },
            { $group: { _id: "$eventId", ticketQuantity: { $sum: "$ticketQuantity" }, confirmedBookings: { $sum: 1 }, confirmedRevenueMinor: { $sum: "$totalMinor" } } },
            { $sort: { ticketQuantity: -1, confirmedRevenueMinor: -1, _id: 1 } },
            { $limit: 5 },
            { $lookup: { from: EventModel.collection.name, localField: "_id", foreignField: "_id", as: "event" } },
            { $unwind: "$event" },
            { $project: { _id: 0, eventId: { $toString: "$_id" }, title: "$event.title", ticketQuantity: 1, confirmedBookings: 1, confirmedRevenueMinor: 1 } },
          ],
          topOrganizersByRevenue: [
            { $match: { status: "CONFIRMED" } },
            { $lookup: { from: EventModel.collection.name, localField: "eventId", foreignField: "_id", as: "event" } },
            { $unwind: "$event" },
            { $group: { _id: "$event.organizerId", confirmedRevenueMinor: { $sum: "$totalMinor" }, confirmedBookings: { $sum: 1 } } },
            { $sort: { confirmedRevenueMinor: -1, confirmedBookings: -1, _id: 1 } },
            { $limit: 5 },
            { $lookup: { from: UserModel.collection.name, localField: "_id", foreignField: "_id", as: "organizer" } },
            { $unwind: { path: "$organizer", preserveNullAndEmptyArrays: true } },
            { $lookup: { from: OrganizerProfileModel.collection.name, localField: "_id", foreignField: "userId", as: "profile" } },
            { $project: {
              _id: 0, organizerId: { $toString: "$_id" }, name: { $ifNull: ["$organizer.name", "Organizer unavailable"] },
              organizationName: { $ifNull: [{ $arrayElemAt: ["$profile.organizationName", 0] }, { $arrayElemAt: ["$profile.displayName", 0] }] },
              confirmedRevenueMinor: 1, confirmedBookings: 1,
            } },
          ],
          ...(includeRevenueBreakdowns ? {
            revenueByEvent: [
              { $match: { status: "CONFIRMED" } },
              { $group: { _id: "$eventId", confirmedRevenueMinor: { $sum: "$totalMinor" }, confirmedBookings: { $sum: 1 } } },
              { $lookup: { from: EventModel.collection.name, localField: "_id", foreignField: "_id", as: "event" } },
              { $unwind: "$event" },
              { $sort: { confirmedRevenueMinor: -1, confirmedBookings: -1, _id: 1 } },
              { $project: { _id: 0, eventId: { $toString: "$_id" }, title: "$event.title", confirmedRevenueMinor: 1, confirmedBookings: 1 } },
            ],
            revenueByOrganizer: [
              { $match: { status: "CONFIRMED" } },
              { $lookup: { from: EventModel.collection.name, localField: "eventId", foreignField: "_id", as: "event" } },
              { $unwind: "$event" },
              { $group: { _id: "$event.organizerId", confirmedRevenueMinor: { $sum: "$totalMinor" }, confirmedBookings: { $sum: 1 } } },
              { $lookup: { from: UserModel.collection.name, localField: "_id", foreignField: "_id", as: "organizer" } },
              { $unwind: { path: "$organizer", preserveNullAndEmptyArrays: true } },
              { $lookup: { from: OrganizerProfileModel.collection.name, localField: "_id", foreignField: "userId", as: "profile" } },
              { $sort: { confirmedRevenueMinor: -1, confirmedBookings: -1, _id: 1 } },
              { $project: {
                _id: 0, organizerId: { $toString: "$_id" }, name: { $ifNull: ["$organizer.name", "Organizer unavailable"] },
                organizationName: { $ifNull: [{ $arrayElemAt: ["$profile.organizationName", 0] }, { $arrayElemAt: ["$profile.displayName", 0] }] },
                confirmedRevenueMinor: 1, confirmedBookings: 1,
              } },
            ],
          } : {}),
        } },
      ]),
    ]);
    const summary = facets?.periodSummary?.[0] ?? { totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0, confirmedRevenueMinor: 0 };
    return {
      lifetime,
      period: summary,
      monthlyBookings: facets?.monthlyBookings ?? [],
      bookingStatusDistribution: facets?.bookingStatusDistribution ?? [],
      eventCategoryDistribution: facets?.eventCategoryDistribution ?? [],
      topEventsByTickets: facets?.topEventsByTickets ?? [],
      topOrganizersByRevenue: facets?.topOrganizersByRevenue ?? [],
      revenueByEvent: facets?.revenueByEvent ?? [],
      revenueByOrganizer: facets?.revenueByOrganizer ?? [],
    };
  }

  async list(query: AdminBookingListQuery) {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.eventId) filter.eventId = new Types.ObjectId(query.eventId);
    if (query.from || query.to) {
      const createdAt: Record<string, Date> = {};
      if (query.from) createdAt.$gte = query.from;
      if (query.to) {
        const inclusiveEnd = new Date(query.to);
        inclusiveEnd.setUTCHours(23, 59, 59, 999);
        createdAt.$lte = inclusiveEnd;
      }
      filter.createdAt = createdAt;
    }
    if (query.q) {
      const pattern = new RegExp(escapeRegex(query.q), "i");
      const [customers, events] = await Promise.all([
        UserModel.find({ role: "CUSTOMER", $or: [{ name: pattern }, { email: pattern }] }).select("_id").lean(),
        EventModel.find({ title: pattern }).select("_id").lean(),
      ]);
      const search: Record<string, unknown>[] = [{ reference: pattern }];
      if (Types.ObjectId.isValid(query.q)) search.push({ _id: new Types.ObjectId(query.q) });
      if (customers.length) search.push({ userId: { $in: customers.map(({ _id }) => _id) } });
      if (events.length) search.push({ eventId: { $in: events.map(({ _id }) => _id) } });
      filter.$or = search;
    }

    const [total, bookings] = await Promise.all([
      BookingModel.countDocuments(filter),
      BookingModel.find(filter).sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.limit).limit(query.limit).populate(bookingPopulation).lean(),
    ]);
    const bookingIds = bookings.map(({ _id }) => _id);
    const organizerIds = bookings.flatMap((booking) => {
      const event = booking.eventId as unknown as { organizerId?: Types.ObjectId | { _id?: Types.ObjectId } } | null;
      const value = event?.organizerId;
      const organizerId = value instanceof Types.ObjectId ? value : value?._id;
      return organizerId ? [organizerId] : [];
    });
    const [quantities, profiles] = await Promise.all([
      bookingIds.length ? BookingItemModel.aggregate([
        { $match: { bookingId: { $in: bookingIds } } },
        { $group: { _id: "$bookingId", ticketQuantity: { $sum: "$quantity" } } },
      ]) : [],
      OrganizerProfileModel.find({ userId: { $in: organizerIds } }).select("userId organizationName displayName").lean(),
    ]);
    const quantityByBooking = new Map(quantities.map((item) => [item._id.toString(), item.ticketQuantity]));
    const organizationByUser = new Map(profiles.map((profile) => [profile.userId.toString(), profile.organizationName ?? profile.displayName]));

    return {
      data: bookings.map((booking) => {
        const customer = booking.userId as unknown as { _id: Types.ObjectId; name?: string; email?: string } | null;
        const event = booking.eventId as unknown as { _id: Types.ObjectId; title?: string; organizerId?: { _id?: Types.ObjectId; name?: string; email?: string }; venueId?: { name?: string; city?: string } } | null;
        const organizerId = event?.organizerId?._id;
        return {
          id: booking._id.toString(), reference: booking.reference, status: booking.status,
          customer: { id: objectIdString(customer?._id), name: customer?.name ?? "Customer", email: customer?.email ?? "" },
          event: { id: objectIdString(event?._id), title: event?.title ?? "Event unavailable", venue: event?.venueId?.name ?? "", city: event?.venueId?.city ?? "" },
          organizer: { id: objectIdString(organizerId), name: event?.organizerId?.name ?? "Organizer unavailable", email: event?.organizerId?.email ?? "", organizationName: organizerId ? organizationByUser.get(organizerId.toString()) ?? "" : "" },
          ticketQuantity: quantityByBooking.get(booking._id.toString()) ?? 0,
          totalMinor: booking.totalMinor, currency: booking.currency, bookedAt: (booking as typeof booking & { createdAt?: Date }).createdAt,
        };
      }),
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  async details(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Booking not found");
    const booking = await BookingModel.findById(id).populate(bookingPopulation).lean();
    if (!booking) throw new HttpError(404, "Booking not found");
    const items = await BookingItemModel.find({ bookingId: booking._id }).sort({ createdAt: 1, _id: 1 })
      .select("ticketName unitPriceMinor quantity totalPriceMinor currency createdAt").lean();
    const customer = booking.userId as unknown as { _id: Types.ObjectId; name?: string; email?: string } | null;
    const event = booking.eventId as unknown as { _id: Types.ObjectId; code?: string; title?: string; startsAt?: Date; endsAt?: Date; organizerId?: { _id?: Types.ObjectId; name?: string; email?: string }; venueId?: { name?: string; address?: string; city?: string; country?: string } } | null;
    const organizerId = event?.organizerId?._id;
    const profile = organizerId ? await OrganizerProfileModel.findOne({ userId: organizerId }).select("organizationName displayName").lean() : null;
    return {
      id: booking._id.toString(), reference: booking.reference, status: booking.status,
      customer: { id: objectIdString(customer?._id), name: customer?.name ?? "Customer", email: customer?.email ?? "" },
      event: event ? {
        id: event._id.toString(), code: event.code ?? "", title: event.title ?? "Event unavailable",
        startsAt: event.startsAt, endsAt: event.endsAt,
        venue: { name: event.venueId?.name ?? "", address: event.venueId?.address ?? "", city: event.venueId?.city ?? "", country: event.venueId?.country ?? "" },
      } : null,
      organizer: { id: objectIdString(organizerId), name: event?.organizerId?.name ?? "Organizer unavailable", email: event?.organizerId?.email ?? "", organizationName: profile?.organizationName ?? profile?.displayName ?? "" },
      tickets: items.map((item) => ({ name: item.ticketName, quantity: item.quantity, unitPriceMinor: item.unitPriceMinor, totalPriceMinor: item.totalPriceMinor, currency: item.currency })),
      ticketQuantity: items.reduce((total, item) => total + item.quantity, 0),
      subtotalMinor: booking.subtotalMinor, discountMinor: booking.discountMinor, taxMinor: booking.taxMinor,
      totalMinor: booking.totalMinor, currency: booking.currency,
      bookedAt: (booking as typeof booking & { createdAt?: Date }).createdAt,
      updatedAt: (booking as typeof booking & { updatedAt?: Date }).updatedAt,
    };
  }
}

export const adminBookingService = new AdminBookingService();
