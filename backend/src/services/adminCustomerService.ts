import mongoose, { Types } from "mongoose";
import { AuditLogModel } from "../models/AuditLog.ts";
import { BookingModel } from "../models/Booking.ts";
import { BookingItemModel } from "../models/BookingItem.ts";
import { UserModel } from "../models/User.ts";
import { HttpError } from "../utils/httpError.ts";
import type { AdminCustomerListQuery } from "../validators/adminCustomerValidators.ts";

const eventPopulation = { path: "eventId", select: "title startsAt endsAt venueId", populate: { path: "venueId", select: "name city" } };

function escapeRegex(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function publicCustomer(user: { _id: Types.ObjectId; name: string; email: string; createdAt?: Date; isBlocked: boolean }, totalBookings: number) {
  return {
    id: user._id.toString(), name: user.name, email: user.email,
    registeredAt: user.createdAt?.toISOString() ?? "", isBlocked: user.isBlocked,
    accountStatus: user.isBlocked ? "SUSPENDED" as const : "ACTIVE" as const,
    totalBookings,
  };
}

export class AdminCustomerService {
  async list(query: AdminCustomerListQuery) {
    const filter: Record<string, unknown> = { role: "CUSTOMER" };
    if (query.status) filter.isBlocked = query.status === "SUSPENDED";
    if (query.q) {
      const pattern = new RegExp(escapeRegex(query.q), "i");
      filter.$or = [{ name: pattern }, { email: pattern }];
    }
    const [total, customers] = await Promise.all([
      UserModel.countDocuments(filter),
      UserModel.find(filter).select("_id name email createdAt isBlocked").sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.limit).limit(query.limit).lean(),
    ]);
    const ids = customers.map((customer) => customer._id);
    const counts = ids.length ? await BookingModel.aggregate([
      { $match: { userId: { $in: ids } } },
      { $group: { _id: "$userId", totalBookings: { $sum: 1 } } },
    ]) : [];
    const countByCustomer = new Map(counts.map((row) => [row._id.toString(), row.totalBookings]));
    return {
      data: customers.map((customer) => publicCustomer(customer, countByCustomer.get(customer._id.toString()) ?? 0)),
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  async details(customerId: string, page: number, limit: number) {
    if (!Types.ObjectId.isValid(customerId)) throw new HttpError(404, "Customer not found");
    const customer = await UserModel.findOne({ _id: customerId, role: "CUSTOMER" })
      .select("_id name email createdAt isBlocked").lean();
    if (!customer) throw new HttpError(404, "Customer not found");

    const userId = customer._id;
    const [summaryRows, total, bookings] = await Promise.all([
      BookingModel.aggregate([
        { $match: { userId } },
        { $group: {
          _id: null,
          totalBookings: { $sum: 1 },
          confirmedBookings: { $sum: { $cond: [{ $eq: ["$status", "CONFIRMED"] }, 1, 0] } },
          cancelledBookings: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        } },
      ]),
      BookingModel.countDocuments({ userId }),
      BookingModel.find({ userId }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate(eventPopulation).lean(),
    ]);
    const bookingIds = bookings.map((booking) => booking._id);
    const quantities = bookingIds.length ? await BookingItemModel.aggregate([
      { $match: { bookingId: { $in: bookingIds } } },
      { $group: { _id: "$bookingId", ticketQuantity: { $sum: "$quantity" } } },
    ]) : [];
    const quantityByBooking = new Map(quantities.map((row) => [row._id.toString(), row.ticketQuantity]));
    const summary = summaryRows[0] ?? { totalBookings: 0, confirmedBookings: 0, cancelledBookings: 0 };

    return {
      customer: publicCustomer(customer, summary.totalBookings),
      bookingSummary: { totalBookings: summary.totalBookings, confirmedBookings: summary.confirmedBookings, cancelledBookings: summary.cancelledBookings },
      bookingHistory: bookings.map((booking) => {
        const event = booking.eventId as unknown as { _id?: Types.ObjectId; title?: string; startsAt?: Date; endsAt?: Date; venueId?: { name?: string; city?: string } } | null;
        return {
          id: booking._id.toString(), reference: booking.reference, status: booking.status,
          ticketQuantity: quantityByBooking.get(booking._id.toString()) ?? 0,
          totalMinor: booking.totalMinor, currency: booking.currency, bookedAt: (booking as typeof booking & { createdAt?: Date }).createdAt,
          event: event ? { id: event._id?.toString() ?? "", title: event.title ?? "Event unavailable", startsAt: event.startsAt, endsAt: event.endsAt, venue: { name: event.venueId?.name ?? "", city: event.venueId?.city ?? "" } } : null,
        };
      }),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async setSuspended(customerId: string, adminId: string, suspended: boolean) {
    if (!Types.ObjectId.isValid(customerId)) throw new HttpError(404, "Customer not found");
    if (customerId === adminId) throw new HttpError(403, "Administrators cannot change their own account status here");
    const customerObjectId = new Types.ObjectId(customerId);
    const adminObjectId = new Types.ObjectId(adminId);
    const session = await mongoose.startSession();
    try {
      let updated: { _id: Types.ObjectId; name: string; email: string; createdAt?: Date; isBlocked: boolean } | null = null;
      await session.withTransaction(async () => {
        const existing = await UserModel.findById(customerObjectId).select("role isBlocked").session(session);
        if (!existing || existing.role !== "CUSTOMER") throw new HttpError(404, "Customer not found");
        if (existing._id.toString() === adminId) throw new HttpError(403, "Administrators cannot change their own account status here");
        if (existing.isBlocked === suspended) throw new HttpError(409, suspended ? "Customer is already suspended" : "Customer is already active");
        updated = await UserModel.findOneAndUpdate(
          { _id: customerObjectId, role: "CUSTOMER", isBlocked: !suspended },
          { $set: { isBlocked: suspended }, $unset: { refreshTokenHash: 1, refreshTokenExpiresAt: 1, resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 }, $inc: { tokenVersion: 1 } },
          { returnDocument: "after", runValidators: true, session },
        ).select("_id name email createdAt isBlocked");
        if (!updated) throw new HttpError(409, "Customer status changed; refresh and try again");
        await AuditLogModel.create([{
          actorId: adminObjectId, action: suspended ? "CUSTOMER_SUSPENDED" : "CUSTOMER_REACTIVATED",
          entityType: "User", entityId: customerId,
          details: { previousStatus: suspended ? "ACTIVE" : "SUSPENDED", newStatus: suspended ? "SUSPENDED" : "ACTIVE" },
        }], { session });
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      if (!updated) throw new Error("Customer status transaction returned no customer");
      return publicCustomer(updated, await BookingModel.countDocuments({ userId: customerObjectId }));
    } catch (error) {
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Customer account management requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally { await session.endSession(); }
  }
}

export const adminCustomerService = new AdminCustomerService();
