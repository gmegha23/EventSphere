import { EventModel } from "../models/Event.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { UserModel } from "../models/User.ts";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { EventCategoryModel } from "../models/EventCategory.ts";
import { VenueModel } from "../models/Venue.ts";
import type { AdminEventReportQuery, AdminOrganizerReportQuery } from "../validators/adminReportValidators.ts";
import { adminBookingService } from "./adminBookingService.ts";

const dayMs = 86_400_000;
function dateRange(from: string, to: string) {
  return { from: new Date(`${from}T00:00:00.000Z`), toExclusive: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + dayMs) };
}
function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export class AdminReportService {
  async events(query: AdminEventReportQuery) {
    const { from, toExclusive } = dateRange(query.from, query.to);
    const match = query.q ? { title: new RegExp(escapeRegex(query.q), "i") } : {};
    const [result] = await EventModel.aggregate([
      { $match: match },
      { $facet: {
        data: [
          { $sort: { startsAt: -1, _id: 1 } }, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit },
          { $lookup: { from: EventCategoryModel.collection.name, localField: "categoryId", foreignField: "_id", as: "category" } },
          { $lookup: { from: VenueModel.collection.name, localField: "venueId", foreignField: "_id", as: "venue" } },
          { $lookup: { from: UserModel.collection.name, localField: "organizerId", foreignField: "_id", as: "organizer" } },
          { $lookup: { from: BookingModel.collection.name, let: { eventId: "$_id" }, pipeline: [
            { $match: { $expr: { $and: [{ $eq: ["$eventId", "$$eventId"] }, { $gte: ["$createdAt", from] }, { $lt: ["$createdAt", toExclusive] }] } } },
            { $lookup: { from: BookingItemModel.collection.name, localField: "_id", foreignField: "bookingId", as: "items" } },
            { $addFields: { ticketQuantity: { $sum: "$items.quantity" } } },
            { $group: {
              _id: null,
              confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
              cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
              ticketsSold: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$ticketQuantity", 0] } },
              confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
            } },
          ], as: "sales" } },
          { $project: {
            _id: 0, id: { $toString: "$_id" }, title: "$title", category: { $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, "Uncategorized"] },
            organizerName: { $ifNull: [{ $arrayElemAt: ["$organizer.name", 0] }, "Organizer unavailable"] },
            startsAt: 1, venue: { $ifNull: [{ $arrayElemAt: ["$venue.name", 0] }, "Venue unavailable"] },
            city: { $ifNull: [{ $arrayElemAt: ["$venue.city", 0] }, ""] }, capacity: 1, availableSeats: 1,
            confirmedBookings: { $ifNull: [{ $arrayElemAt: ["$sales.confirmedBookings", 0] }, 0] },
            cancelledBookings: { $ifNull: [{ $arrayElemAt: ["$sales.cancelledBookings", 0] }, 0] },
            ticketsSold: { $ifNull: [{ $arrayElemAt: ["$sales.ticketsSold", 0] }, 0] },
            confirmedRevenueMinor: { $ifNull: [{ $arrayElemAt: ["$sales.confirmedRevenueMinor", 0] }, 0] },
          } },
        ],
        total: [{ $count: "value" }],
      } },
    ]);
    const total = result?.total?.[0]?.value ?? 0;
    return { data: result?.data ?? [], pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } };
  }

  async organizers(query: AdminOrganizerReportQuery) {
    const { from, toExclusive } = dateRange(query.from, query.to);
    const match: Record<string, unknown> = {};
    if (query.status) match.status = query.status;
    if (query.q) {
      const pattern = new RegExp(escapeRegex(query.q), "i");
      match.$or = [{ displayName: pattern }, { organizationName: pattern }, { "user.name": pattern }, { "user.email": pattern }];
    }
    const [result] = await OrganizerProfileModel.aggregate([
      ...(query.status ? [{ $match: { status: query.status } }] : []),
      { $lookup: { from: UserModel.collection.name, localField: "userId", foreignField: "_id", as: "user" } },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      ...(query.q ? [{ $match: match }] : []),
      { $facet: {
        data: [
          { $sort: { "user.name": 1, displayName: 1, _id: 1 } }, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit },
          { $lookup: { from: EventModel.collection.name, localField: "userId", foreignField: "organizerId", as: "events" } },
          { $addFields: {
            eventIds: { $map: { input: "$events", as: "event", in: "$$event._id" } },
            totalEvents: { $size: "$events" },
            publishedEvents: { $size: { $filter: { input: "$events", as: "event", cond: { $eq: ["$$event.publicationStatus", "PUBLISHED"] } } } },
          } },
          { $lookup: { from: BookingModel.collection.name, let: { eventIds: "$eventIds" }, pipeline: [
            { $match: { $expr: { $and: [{ $in: ["$eventId", "$$eventIds"] }, { $gte: ["$createdAt", from] }, { $lt: ["$createdAt", toExclusive] }] } } },
            { $group: {
              _id: null,
              confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
              confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
            } },
          ], as: "sales" } },
          { $project: {
            _id: 0, id: { $toString: "$userId" }, name: { $ifNull: ["$user.name", "$displayName"] }, organizationName: { $ifNull: ["$organizationName", "$displayName"] },
            status: 1, totalEvents: 1, publishedEvents: 1,
            confirmedBookings: { $ifNull: [{ $arrayElemAt: ["$sales.confirmedBookings", 0] }, 0] },
            confirmedRevenueMinor: { $ifNull: [{ $arrayElemAt: ["$sales.confirmedRevenueMinor", 0] }, 0] },
          } },
        ],
        total: [{ $count: "value" }],
      } },
    ]);
    const total = result?.total?.[0]?.value ?? 0;
    return { data: result?.data ?? [], pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } };
  }

  async revenue(from: string, to: string) {
    const range = dateRange(from, to);
    const analytics = await adminBookingService.dashboardAnalytics(range.from, range.toExclusive, true);
    return {
      reportingPeriod: { from, to },
      grossConfirmedBookingAmountMinor: analytics.period.confirmedRevenueMinor,
      monthlyRevenue: analytics.monthlyBookings.map((row: { month: Date; confirmedRevenueMinor: number }) => ({ month: row.month, confirmedRevenueMinor: row.confirmedRevenueMinor })),
      bookingStatusDistribution: analytics.bookingStatusDistribution,
      revenueByEvent: analytics.revenueByEvent,
      revenueByOrganizer: analytics.revenueByOrganizer,
      paymentSettlementAvailable: false,
    };
  }
}

export const adminReportService = new AdminReportService();
