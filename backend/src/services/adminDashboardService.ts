import { BookingModel } from "../models/Booking.ts";
import { EventModel } from "../models/Event.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { UserModel } from "../models/User.ts";
import { adminBookingService } from "./adminBookingService.ts";

const day = 86_400_000;
function range(from: string, to: string) {
  return { $gte: new Date(`${from}T00:00:00.000Z`), $lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + day) };
}
function countByKey(rows: Array<{ _id: string; count?: number; applications?: number }>, key: string) {
  return rows.find((row) => row._id === key)?.count ?? rows.find((row) => row._id === key)?.applications ?? 0;
}

type ActivityType = "BOOKING" | "CUSTOMER_REGISTERED" | "ORGANIZER_REGISTERED" | "EVENT_SUBMITTED" | "EVENT_APPROVED" | "EVENT_REJECTED" | "BOOKING_CANCELLED";
type Activity = { id: string; type: ActivityType; title: string; description: string; occurredAt: Date | undefined; status?: string };

export class AdminDashboardService {
  async summary(from: string, to: string) {
    const createdAt = range(from, to);
    const reviewedAt = range(from, to);
    const updatedAt = range(from, to);
    const [users, organizers, events, bookingAnalytics, activity] = await Promise.all([
      UserModel.aggregate([
        { $match: { role: { $in: ["CUSTOMER", "ORGANIZER"] } } },
        { $facet: {
          lifetime: [{ $group: { _id: "$role", count: { $sum: 1 } } }],
          period: [{ $match: { createdAt } }, { $group: { _id: "$role", count: { $sum: 1 } } }],
        } },
      ]),
      OrganizerProfileModel.aggregate([
        { $facet: {
          lifetime: [{ $group: { _id: "$status", applications: { $sum: 1 } } }],
          period: [{ $match: { createdAt } }, { $group: { _id: "$status", applications: { $sum: 1 } } }],
        } },
      ]),
      EventModel.aggregate([
        { $facet: {
          lifetime: [{ $group: {
            _id: null, totalEvents: { $sum: 1 },
            publishedEvents: { $sum: { $cond: [{ $eq: ["$publicationStatus", "PUBLISHED"] }, 1, 0] } },
            pendingEventReviews: { $sum: { $cond: [{ $eq: ["$approvalStatus", "PENDING_REVIEW"] }, 1, 0] } },
          } }],
          period: [{ $group: {
            _id: null,
            newEvents: { $sum: { $cond: [{ $and: [{ $gte: ["$createdAt", createdAt.$gte] }, { $lt: ["$createdAt", createdAt.$lt] }] }, 1, 0] } },
            publishedEvents: { $sum: { $cond: [{ $and: [{ $gte: ["$publishedAt", createdAt.$gte] }, { $lt: ["$publishedAt", createdAt.$lt] }] }, 1, 0] } },
            pendingSubmissions: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "PENDING_REVIEW"] }, { $gte: ["$updatedAt", updatedAt.$gte] }, { $lt: ["$updatedAt", updatedAt.$lt] }] }, 1, 0] } },
            approvedEvents: { $sum: { $cond: [{ $and: [{ $eq: ["$approvalStatus", "APPROVED"] }, { $gte: ["$reviewedAt", reviewedAt.$gte] }, { $lt: ["$reviewedAt", reviewedAt.$lt] }] }, 1, 0] } },
            rejectedEvents: { $sum: { $cond: [{ $and: [{ $eq: ["$approvalStatus", "REJECTED"] }, { $gte: ["$reviewedAt", reviewedAt.$gte] }, { $lt: ["$reviewedAt", reviewedAt.$lt] }] }, 1, 0] } },
          } }],
        } },
      ]),
      adminBookingService.dashboardAnalytics(new Date(createdAt.$gte), new Date(createdAt.$lt)),
      this.recentActivity(createdAt, reviewedAt, updatedAt),
    ]);

    const userSummary = users[0] ?? { lifetime: [], period: [] };
    const organizerSummary = organizers[0] ?? { lifetime: [], period: [] };
    const eventSummary = events[0] ?? { lifetime: [], period: [] };
    const lifetimeEvents = eventSummary.lifetime[0] ?? { totalEvents: 0, publishedEvents: 0, pendingEventReviews: 0 };
    const periodEvent = eventSummary.period[0] ?? { newEvents: 0, publishedEvents: 0, pendingSubmissions: 0, approvedEvents: 0, rejectedEvents: 0 };
    return {
      reportingPeriod: { from, to },
      lifetime: {
        totalCustomers: countByKey(userSummary.lifetime, "CUSTOMER"),
        totalOrganizers: countByKey(userSummary.lifetime, "ORGANIZER"),
        pendingOrganizerApplications: countByKey(organizerSummary.lifetime, "PENDING"),
        approvedOrganizers: countByKey(organizerSummary.lifetime, "APPROVED"),
        totalEvents: lifetimeEvents.totalEvents,
        publishedEvents: lifetimeEvents.publishedEvents,
        pendingEventReviews: lifetimeEvents.pendingEventReviews,
        ...bookingAnalytics.lifetime,
      },
      period: {
        newCustomers: countByKey(userSummary.period, "CUSTOMER"),
        newOrganizerApplications: (organizerSummary.period as Array<{ _id: string; applications: number }>).reduce((sum, item) => sum + item.applications, 0),
        newEvents: periodEvent.newEvents ?? 0,
        publishedEvents: periodEvent.publishedEvents ?? 0,
        pendingSubmissions: periodEvent.pendingSubmissions ?? 0,
        approvedEvents: periodEvent.approvedEvents ?? 0,
        rejectedEvents: periodEvent.rejectedEvents ?? 0,
        ...bookingAnalytics.period,
      },
      analytics: {
        monthlyBookings: bookingAnalytics.monthlyBookings,
        bookingStatusDistribution: bookingAnalytics.bookingStatusDistribution,
        eventCategoryDistribution: bookingAnalytics.eventCategoryDistribution,
        topEventsByTickets: bookingAnalytics.topEventsByTickets,
        topOrganizersByRevenue: bookingAnalytics.topOrganizersByRevenue,
      },
      recentActivity: activity,
    };
  }

  private async recentActivity(createdAt: Record<string, Date>, reviewedAt: Record<string, Date>, updatedAt: Record<string, Date>) {
    const [bookings, customers, organizerProfiles, submissions, reviews, cancellations] = await Promise.all([
      BookingModel.find({ createdAt }).sort({ createdAt: -1, _id: -1 }).limit(8)
        .select("_id reference status totalMinor currency createdAt userId eventId")
        .populate({ path: "userId", select: "name email" }).populate({ path: "eventId", select: "title" }).lean(),
      UserModel.find({ role: "CUSTOMER", createdAt }).sort({ createdAt: -1, _id: -1 }).limit(5).select("_id name email createdAt").lean(),
      OrganizerProfileModel.find({ createdAt }).sort({ createdAt: -1, _id: -1 }).limit(5)
        .select("_id displayName organizationName createdAt userId").populate({ path: "userId", select: "name email" }).lean(),
      EventModel.find({ status: "PENDING_REVIEW", updatedAt }).sort({ updatedAt: -1, _id: -1 }).limit(5)
        .select("_id title updatedAt").lean(),
      EventModel.find({ reviewedAt, approvalStatus: { $in: ["APPROVED", "REJECTED"] } }).sort({ reviewedAt: -1, _id: -1 }).limit(8)
        .select("_id title approvalStatus reviewedAt").populate({ path: "reviewedBy", select: "name" }).lean(),
      BookingModel.find({ status: "CANCELLED", updatedAt }).sort({ updatedAt: -1, _id: -1 }).limit(5)
        .select("_id reference updatedAt userId eventId").populate({ path: "userId", select: "name" }).populate({ path: "eventId", select: "title" }).lean(),
    ]);

    const activity: Activity[] = [];
    for (const booking of bookings) {
      const user = booking.userId as unknown as { name?: string } | null;
      const event = booking.eventId as unknown as { title?: string } | null;
      activity.push({ id: `booking-${booking._id}`, type: "BOOKING", title: "Booking recorded", description: `${user?.name ?? "A customer"} · ${event?.title ?? booking.reference}`, occurredAt: (booking as typeof booking & { createdAt?: Date }).createdAt, status: booking.status });
    }
    for (const customer of customers) activity.push({ id: `customer-${customer._id}`, type: "CUSTOMER_REGISTERED", title: "Customer registered", description: `${customer.name} · ${customer.email}`, occurredAt: customer.createdAt });
    for (const profile of organizerProfiles) {
      const user = profile.userId as unknown as { name?: string; email?: string } | null;
      activity.push({ id: `organizer-${profile._id}`, type: "ORGANIZER_REGISTERED", title: "Organizer application received", description: profile.organizationName ?? profile.displayName ?? user?.name ?? "Organizer", occurredAt: profile.createdAt, status: profile.status });
    }
    for (const event of submissions) activity.push({ id: `submission-${event._id}`, type: "EVENT_SUBMITTED", title: "Event submitted for review", description: event.title, occurredAt: (event as typeof event & { updatedAt?: Date }).updatedAt });
    for (const event of reviews) {
      const reviewer = event.reviewedBy as unknown as { name?: string } | null;
      const approved = event.approvalStatus === "APPROVED";
      activity.push({ id: `event-review-${event._id}`, type: approved ? "EVENT_APPROVED" : "EVENT_REJECTED", title: approved ? "Event approved" : "Event rejected", description: `${event.title}${reviewer?.name ? ` · ${reviewer.name}` : ""}`, occurredAt: event.reviewedAt, status: event.approvalStatus });
    }
    for (const booking of cancellations) {
      const user = booking.userId as unknown as { name?: string } | null;
      const event = booking.eventId as unknown as { title?: string } | null;
      activity.push({ id: `cancellation-${booking._id}`, type: "BOOKING_CANCELLED", title: "Booking cancelled", description: `${user?.name ?? "A customer"} · ${event?.title ?? booking.reference} · ${booking.reference}`, occurredAt: (booking as typeof booking & { updatedAt?: Date }).updatedAt, status: "CANCELLED" });
    }
    return activity.sort((a, b) => (b.occurredAt?.getTime() ?? 0) - (a.occurredAt?.getTime() ?? 0)).slice(0, 25);
  }
}

export const adminDashboardService = new AdminDashboardService();
