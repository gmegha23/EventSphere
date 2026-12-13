import { Types } from "mongoose";
import { EventModel } from "../models/Event.ts";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { UserModel } from "../models/User.ts";
import { HttpError } from "../utils/httpError.ts";
import { EventService } from "./eventService.ts";
import type { CreateEventInput, UpdateEventInput } from "../validators/eventValidators.ts";
import type { UpdateOrganizerProfileInput } from "../validators/organizerProfileValidators.ts";

const eventService = new EventService();
export class WorkflowService {
  async organizerDashboard(ownerId: string) {
    const events = await EventModel.find({ organizerId: ownerId }).select("_id title startsAt capacity availableSeats publicationStatus approvalStatus").sort({ startsAt: 1 }).lean();
    const eventIds = events.map((event) => event._id);
    const perEvent = eventIds.length ? await BookingModel.aggregate([
      { $match: { eventId: { $in: eventIds } } },
      { $lookup: { from: BookingItemModel.collection.name, localField: "_id", foreignField: "bookingId", as: "items" } },
      { $addFields: { ticketQuantity: { $sum: "$items.quantity" } } },
      { $group: {
        _id: "$eventId",
        totalBookings: { $sum: 1 },
        confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
        cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
        confirmedTickets: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$ticketQuantity", 0] } },
      } },
    ]) : [];
    const statsByEvent = new Map(perEvent.map((row) => [row._id.toString(), row]));
    const bookingTotals = perEvent.reduce((totals, row) => ({
      totalBookings: totals.totalBookings + row.totalBookings,
      confirmedBookings: totals.confirmedBookings + row.confirmedBookings,
      cancelledBookings: totals.cancelledBookings + row.cancelledBookings,
      confirmedRevenueMinor: totals.confirmedRevenueMinor + row.confirmedRevenueMinor,
    }), { totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0, confirmedRevenueMinor: 0 });

    const rangeStart = new Date();
    rangeStart.setDate(1); rangeStart.setHours(0, 0, 0, 0); rangeStart.setMonth(rangeStart.getMonth() - 5);
    const bookingTrend = eventIds.length ? await BookingModel.aggregate([
      { $match: { eventId: { $in: eventIds }, createdAt: { $gte: rangeStart } } },
      { $group: {
        _id: { year: { $year: "$createdAt" }, month: { $month: "$createdAt" } },
        confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
        cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        confirmedRevenueMinor: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, "$totalMinor", 0] } },
      } },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]).then((rows) => rows.map((row) => ({
      month: new Date(row._id.year, row._id.month - 1, 1).toISOString(),
      confirmedBookings: row.confirmedBookings,
      cancelledBookings: row.cancelledBookings,
      confirmedRevenueMinor: row.confirmedRevenueMinor,
    }))) : [];

    const upcomingRows = await EventModel.find({ organizerId: ownerId, startsAt: { $gte: new Date() } }).sort({ startsAt: 1 }).limit(4).select("_id").lean();
    const [upcomingEvents, recentBookings] = await Promise.all([
      Promise.all(upcomingRows.map((event) => eventService.get(event._id.toString(), false, ownerId))),
      this.organizerBookings(ownerId, { page: 1, limit: 5 }),
    ]);
    const eventPerformance = events.map((event) => {
      const stats = statsByEvent.get(event._id.toString());
      return {
        eventId: event._id.toString(), title: event.title, startsAt: event.startsAt,
        totalSeats: event.capacity, availableSeats: event.availableSeats,
        publicationStatus: event.publicationStatus,
        totalBookings: stats?.totalBookings ?? 0,
        confirmedBookings: stats?.confirmedBookings ?? 0,
        cancelledBookings: stats?.cancelledBookings ?? 0,
        ticketsSold: stats?.confirmedTickets ?? 0,
        confirmedRevenueMinor: stats?.confirmedRevenueMinor ?? 0,
      };
    });
    return {
      totalEvents: events.length,
      publishedEvents: events.filter((event) => event.publicationStatus === "PUBLISHED" && event.approvalStatus === "APPROVED").length,
      ...bookingTotals,
      bookingTrend,
      recentBookings: recentBookings.data,
      upcomingEvents,
      eventPerformance,
    };
  }

  async organizerBookings(ownerId: string, query: { q?: string; eventId?: string; status?: "CONFIRMED" | "CANCELLED"; page: number; limit: number }) {
    const ownerEvents = await EventModel.find({ organizerId: ownerId }).select("_id").lean();
    let eventIds = ownerEvents.map((event) => event._id);
    if (query.eventId) {
      if (!Types.ObjectId.isValid(query.eventId)) throw new HttpError(404, "Event not found");
      const ownedEvent = ownerEvents.find((event) => event._id.toString() === query.eventId);
      if (!ownedEvent) throw new HttpError(404, "Event not found");
      eventIds = [ownedEvent._id];
    }
    if (!eventIds.length) return { data: [], pagination: { page: query.page, limit: query.limit, total: 0, pages: 0 } };

    const filter: Record<string, any> = { eventId: { $in: eventIds }, status: { $in: ["CONFIRMED", "CANCELLED"] } };
    if (query.status) filter.status = query.status;
    if (query.q?.trim()) {
      const term = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(term, "i");
      const customers = await UserModel.find({ role: "CUSTOMER", name: pattern }).select("_id").lean();
      filter.$or = [{ reference: pattern }, ...(customers.length ? [{ userId: { $in: customers.map((customer) => customer._id) } }] : [])];
      if (Types.ObjectId.isValid(query.q.trim())) filter.$or.push({ _id: new Types.ObjectId(query.q.trim()) });
    }

    const [total, bookings] = await Promise.all([
      BookingModel.countDocuments(filter),
      BookingModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit)
        .populate([{ path: "userId", select: "name email" }, { path: "eventId", select: "title" }]).lean(),
    ]);
    const bookingIds = bookings.map((booking) => booking._id);
    const quantities = await BookingItemModel.aggregate([
      { $match: { bookingId: { $in: bookingIds } } },
      { $group: { _id: "$bookingId", ticketQuantity: { $sum: "$quantity" } } },
    ]);
    const quantityByBooking = new Map(quantities.map((entry) => [entry._id.toString(), entry.ticketQuantity]));
    return {
      data: bookings.map((booking) => {
        const customer = booking.userId as unknown as { _id: Types.ObjectId; name?: string; email?: string } | null;
        const event = booking.eventId as unknown as { _id: Types.ObjectId; title?: string } | null;
        return {
          id: booking._id.toString(), reference: booking.reference, status: booking.status,
          customer: { name: customer?.name ?? "Customer", email: customer?.email ?? "" },
          event: { id: event?._id.toString() ?? "", title: event?.title ?? "Event unavailable" },
          ticketQuantity: quantityByBooking.get(booking._id.toString()) ?? 0,
          totalMinor: booking.totalMinor, currency: booking.currency, bookedAt: (booking as typeof booking & { createdAt?: Date }).createdAt,
        };
      }),
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  async organizers(query: { status?: string; q?: string; page: number; limit: number }) {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.q?.trim()) {
      const term = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(term, "i");
      const users = await UserModel.find({ $or: [{ name: pattern }, { email: pattern }] }).select("_id").lean();
      filter.$or = [{ organizationName: pattern }, { displayName: pattern }, { userId: { $in: users.map((user) => user._id) } }];
    }
    const profiles = await OrganizerProfileModel.find(filter).sort({ createdAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).populate("userId", "name email").lean();
    const total = await OrganizerProfileModel.countDocuments(filter);
    const data = profiles.map((profile) => ({ id: profile._id.toString(), name: (profile.userId as unknown as { name?: string }).name ?? "", email: (profile.userId as unknown as { email?: string }).email ?? "", organizationName: profile.organizationName ?? profile.displayName, website: profile.website ?? "", bio: profile.bio ?? "", status: profile.status, rejectionReason: profile.rejectionReason ?? "", registeredAt: profile.createdAt }));
    const counts = await OrganizerProfileModel.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
    return { data, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) }, counts: Object.fromEntries(counts.map((row) => [row._id, row.count])) };
  }

  async organizer(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Organizer request not found");
    const profile = await OrganizerProfileModel.findById(id).populate("userId", "name email").lean();
    if (!profile) throw new HttpError(404, "Organizer request not found");
    const user = profile.userId as unknown as { name: string; email: string };
    return { id: profile._id.toString(), userId: (profile.userId as unknown as Types.ObjectId)._id?.toString?.() ?? String(profile.userId), name: user.name, email: user.email, organizationName: profile.organizationName ?? profile.displayName, website: profile.website ?? "", bio: profile.bio ?? "", status: profile.status, rejectionReason: profile.rejectionReason ?? "", registeredAt: profile.createdAt, approvedAt: profile.approvedAt, rejectedAt: profile.rejectedAt };
  }

  async organizerProfile(userId: string) {
    const profile = await OrganizerProfileModel.findOne({ userId }).select("displayName organizationName bio website status approvedAt rejectedAt rejectionReason createdAt").lean();
    if (!profile) throw new HttpError(404, "Organizer profile not found");
    const user = await UserModel.findOne({ _id: userId, role: "ORGANIZER" }).select("name email").lean();
    if (!user) throw new HttpError(404, "Organizer account not found");
    return { name: user.name, email: user.email, organizationName: profile.organizationName ?? profile.displayName, about: profile.bio ?? "", website: profile.website ?? "", status: profile.status, approvedAt: profile.approvedAt, rejectedAt: profile.rejectedAt, rejectionReason: profile.rejectionReason ?? "", registeredAt: profile.createdAt };
  }

  async updateOrganizerProfile(userId: string, input: UpdateOrganizerProfileInput) {
    const [user, profile] = await Promise.all([
      UserModel.findOne({ _id: userId, role: "ORGANIZER" }),
      OrganizerProfileModel.findOne({ userId }),
    ]);
    if (!user || !profile) throw new HttpError(404, "Organizer profile not found");
    const previousName = user.name;
    if (input.name !== undefined) user.name = input.name;
    if (input.organizationName !== undefined) {
      profile.organizationName = input.organizationName;
      profile.displayName = input.organizationName;
    }
    if (input.about !== undefined) profile.bio = input.about;
    if (input.website !== undefined) profile.website = input.website || undefined;
    if (input.name !== undefined) await user.save();
    try { await profile.save(); }
    catch (error) {
      if (input.name !== undefined) {
        user.name = previousName;
        await user.save().catch(() => undefined);
      }
      throw error;
    }
    return this.organizerProfile(userId);
  }

  async reviewOrganizer(id: string, adminId: string, decision: "APPROVED" | "REJECTED", reason?: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Organizer request not found");
    if (decision === "REJECTED" && !reason?.trim()) throw new HttpError(400, "A rejection reason is required");
    const profile = await OrganizerProfileModel.findOneAndUpdate(
      { _id: id, status: "PENDING" },
      { $set: { status: decision, reviewedBy: new Types.ObjectId(adminId), ...(decision === "APPROVED" ? { approvedAt: new Date() } : { rejectedAt: new Date(), rejectionReason: reason!.trim() }) }, ...(decision === "APPROVED" ? { $unset: { rejectionReason: 1, rejectedAt: 1 } } : {}) },
      { returnDocument: "after", runValidators: true },
    );
    if (!profile) throw new HttpError(409, "Organizer request is no longer pending");
    return this.organizer(profile.id);
  }

  async organizerEvents(ownerId: string) {
    const rows = await EventModel.find({ organizerId: ownerId }).sort({ updatedAt: -1 }).select("_id").lean();
    return Promise.all(rows.map((row) => eventService.get(row._id.toString(), false, ownerId)));
  }

  async getOrganizerEvent(id: string, ownerId: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const event = await EventModel.findOne({ _id: id, organizerId: ownerId });
    if (!event) throw new HttpError(404, "Event not found");
    return eventService.get(id, false, ownerId);
  }

  async createOrganizerEvent(input: CreateEventInput, ownerId: string) {
    const approved = await OrganizerProfileModel.exists({ userId: ownerId, status: "APPROVED" });
    if (!approved) throw new HttpError(403, "Organizer approval is required before creating events");
    return eventService.create({ ...input, status: "DRAFT", featured: false }, ownerId);
  }

  async updateOrganizerEvent(id: string, input: UpdateEventInput, ownerId: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const event = await EventModel.findOne({ _id: id, organizerId: ownerId });
    if (!event) throw new HttpError(404, "Event not found");
    if (!["DRAFT", "REJECTED"].includes(event.status)) throw new HttpError(409, "Only draft or rejected events can be edited");
    const { featured: _ignoredFeatured, ...safeInput } = input;
    return eventService.update(id, { ...safeInput, featured: false }, ownerId);
  }

  async deleteOrganizerEvent(id: string, ownerId: string) {
    const event = await EventModel.findOne({ _id: id, organizerId: ownerId });
    if (!event) throw new HttpError(404, "Event not found");
    if (!["DRAFT", "REJECTED"].includes(event.status)) throw new HttpError(409, "Only draft or rejected events can be deleted");
    return eventService.remove(id, ownerId);
  }

  async submitEvent(id: string, ownerId: string) {
    const result = await EventModel.findOneAndUpdate({ _id: id, organizerId: ownerId, status: { $in: ["DRAFT", "REJECTED"] } }, { $set: { status: "PENDING_REVIEW", approvalStatus: "PENDING_REVIEW" }, $unset: { rejectionReason: 1, reviewedAt: 1, reviewedBy: 1 } }, { returnDocument: "after", runValidators: true });
    if (!result) throw new HttpError(409, "Event cannot be submitted; check ownership and event status");
    return result;
  }

  async reviewEvent(id: string, adminId: string, decision: "APPROVED" | "REJECTED", reason?: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    if (decision === "REJECTED" && !reason?.trim()) throw new HttpError(400, "A rejection reason is required");
    const event = await EventModel.findOneAndUpdate({ _id: id, status: "PENDING_REVIEW" }, { $set: { status: decision, approvalStatus: decision, reviewedAt: new Date(), reviewedBy: new Types.ObjectId(adminId), ...(decision === "REJECTED" ? { rejectionReason: reason!.trim() } : {}) }, ...(decision === "APPROVED" ? { $unset: { rejectionReason: 1 } } : {}) }, { returnDocument: "after", runValidators: true });
    if (!event) throw new HttpError(409, "Event is no longer pending review");
    return event;
  }

  async publishEvent(id: string, publish: boolean) {
    const current = await EventModel.findById(id);
    if (!current) throw new HttpError(404, "Event not found");
    if (publish && current.approvalStatus !== "APPROVED" && current.status !== "APPROVED") throw new HttpError(409, "Only approved events can be published");
    if (!publish && !["PUBLISHED", "APPROVED"].includes(current.status)) throw new HttpError(409, "Only approved or published events can be unpublished");
    if (publish) { current.publicationStatus = "PUBLISHED"; current.status = "PUBLISHED"; current.publishedAt = new Date(); }
    else { current.publicationStatus = "UNPUBLISHED"; current.status = "APPROVED"; current.publishedAt = undefined; }
    await current.save();
    return current;
  }

  async pendingEvents(status?: string) {
    const filter: Record<string, unknown> = status ? { status } : { status: "PENDING_REVIEW" };
    const rows = await EventModel.find(filter).sort({ updatedAt: 1 }).select("_id").lean();
    return Promise.all(rows.map((row) => eventService.get(row._id.toString(), true)));
  }
}

export const workflowService = new WorkflowService();
