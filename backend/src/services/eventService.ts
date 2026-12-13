import mongoose, { Types } from "mongoose";
import { BookingModel } from "../models/Booking.ts";
import { EventCategoryModel } from "../models/EventCategory.ts";
import { EventModel, type Event } from "../models/Event.ts";
import { SeatModel } from "../models/Seat.ts";
import { TicketTypeModel } from "../models/TicketType.ts";
import { VenueModel } from "../models/Venue.ts";
import { UserModel } from "../models/User.ts";
import { HttpError } from "../utils/httpError.ts";
import type { CreateEventInput, EventQuery, UpdateEventInput } from "../validators/eventValidators.ts";

type EventDoc = InstanceType<typeof EventModel>;
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function eventDto(event: EventDoc, priceByEvent?: Map<string, number>) {
  event.$session(null);
  const populated = await event.populate([{ path: "categoryId", select: "name slug" }, { path: "venueId", select: "name address city country timezone" }]);
  const value = populated.toObject() as unknown as Event & { _id: Types.ObjectId; categoryId: { _id: Types.ObjectId; name: string; slug: string }; venueId: { _id: Types.ObjectId; name: string; address: string; city: string; country: string; timezone: string } };
  const ticketPriceMinor = priceByEvent?.get(value._id.toString()) ?? 0;
  return {
    id: value._id.toString(), code: value.code, title: value.title, description: value.description, bannerUrl: value.bannerUrl ?? "",
    startsAt: value.startsAt, endsAt: value.endsAt, eventDate: value.startsAt, status: value.status, approvalStatus: value.approvalStatus ?? value.status, publicationStatus: value.publicationStatus ?? (value.status === "APPROVED" ? "PUBLISHED" : "UNPUBLISHED"), rejectionReason: value.rejectionReason ?? "", featured: value.featured,
    category: value.categoryId?.name ?? "", categoryId: value.categoryId?._id.toString(),
    venue: { id: value.venueId?._id.toString(), name: value.venueId?.name ?? "", address: value.venueId?.address ?? "", city: value.venueId?.city ?? "", country: value.venueId?.country ?? "", timezone: value.venueId?.timezone ?? "" },
    city: value.venueId?.city ?? "", address: value.venueId?.address ?? "",
    ticketPriceMinor, ticketPrice: ticketPriceMinor / 100, capacity: value.capacity, totalSeats: value.capacity,
    availableSeats: value.availableSeats, reservedSeats: value.reservedSeats, soldSeats: value.soldSeats,
    createdBy: (value.createdBy ?? value.organizerId).toString(), createdAt: value.createdAt, updatedAt: value.updatedAt,
    isPast: value.endsAt.getTime() <= Date.now(), isSoldOut: value.availableSeats <= 0,
  };
}

async function currentPrices(eventIds: Types.ObjectId[]) {
  const tickets = await TicketTypeModel.find({ eventId: { $in: eventIds } }).sort({ priceMinor: 1 }).select("eventId priceMinor").lean();
  const prices = new Map<string, number>();
  for (const ticket of tickets) if (!prices.has(ticket.eventId.toString())) prices.set(ticket.eventId.toString(), ticket.priceMinor);
  return prices;
}

export class EventService {
  async create(input: CreateEventInput, adminId: string) {
    const session = await mongoose.startSession();
    try {
      let created: EventDoc | undefined;
      await session.withTransaction(async () => {
        const category = await EventCategoryModel.findOne({ _id: input.categoryId, active: true }).session(session);
        if (!category) throw new HttpError(400, "Select an active event category");
        const [venue] = await VenueModel.create([input.venue], { session });
        const [event] = await EventModel.create([{
          code: input.code, title: input.title, description: input.description, bannerUrl: input.bannerUrl || undefined,
          startsAt: input.startsAt, endsAt: input.endsAt, status: input.status,
          approvalStatus: input.status === "APPROVED" || input.status === "PUBLISHED" ? "APPROVED" : input.status === "REJECTED" ? "REJECTED" : "DRAFT",
          publicationStatus: input.status === "APPROVED" || input.status === "PUBLISHED" ? "PUBLISHED" : "UNPUBLISHED", capacity: input.totalSeats,
          availableSeats: input.totalSeats, reservedSeats: 0, soldSeats: 0, featured: input.featured,
          organizerId: new Types.ObjectId(adminId), createdBy: new Types.ObjectId(adminId), categoryId: category._id, venueId: venue._id,
        }], { session });
        await TicketTypeModel.create([{
          eventId: event._id, kind: "STANDARD", name: "General Admission", priceMinor: Math.round(input.ticketPrice * 100),
          currency: "INR", capacity: input.totalSeats, availableCount: input.totalSeats, reservedCount: 0, soldCount: 0,
          salesStart: new Date(), salesEnd: event.startsAt,
        }], { session });
        created = event;
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      if (!created) throw new Error("Event creation transaction returned no event");
      return eventDto(created, new Map([[created._id.toString(), Math.round(input.ticketPrice * 100)]]));
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new HttpError(409, "An event with this code already exists");
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Event management requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally { await session.endSession(); }
  }

  async list(query: EventQuery, admin = false) {
    const filter: Record<string, unknown> = {};
    if (!admin) {
      filter.status = { $in: ["APPROVED", "PUBLISHED"] };
      filter.approvalStatus = "APPROVED";
      filter.publicationStatus = "PUBLISHED";
      filter.startsAt = { $gte: new Date() };
    }
    else if (query.status) filter.status = query.status;
    if (admin && query.organizer) {
      const pattern = new RegExp(escapeRegex(query.organizer), "i");
      const users = await UserModel.find({ role: "ORGANIZER", $or: [{ name: pattern }, { email: pattern }] }).select("_id").lean();
      filter.organizerId = { $in: users.map((user) => user._id) };
    }
    if (query.featured === "true") filter.featured = true;
    if (query.categoryId) filter.categoryId = new Types.ObjectId(query.categoryId);
    else if (query.category) {
      const category = await EventCategoryModel.findOne({ active: true, $or: [{ slug: query.category.toLowerCase() }, { name: new RegExp(`^${escapeRegex(query.category)}$`, "i") }] }).select("_id").lean();
      if (!category) return { data: [], pagination: { page: query.page, limit: query.limit, total: 0, pages: 0 } };
      filter.categoryId = category._id;
    }
    if (query.from || query.to) {
      const existingRange = (filter.startsAt ?? {}) as { $gte?: Date; $lte?: Date };
      const lowerBound = query.from && existingRange.$gte ? new Date(Math.max(query.from.getTime(), existingRange.$gte.getTime())) : query.from ?? existingRange.$gte;
      filter.startsAt = { ...(lowerBound ? { $gte: lowerBound } : {}), ...(query.to ? { $lte: query.to } : existingRange.$lte ? { $lte: existingRange.$lte } : {}) };
    }
    if (query.city) {
      const cityVenues = await VenueModel.find({ city: new RegExp(escapeRegex(query.city), "i") }).select("_id").lean();
      filter.venueId = { $in: cityVenues.map((venue) => venue._id) };
    }
    const q = query.q ?? query.search;
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      const venues = await VenueModel.find({ $or: [{ name: pattern }, { city: pattern }] }).select("_id").lean();
      const andFilters = (filter.$and ??= []) as Array<Record<string, unknown>>;
      andFilters.push({ $or: [{ title: pattern }, { description: pattern }, { venueId: { $in: venues.map((venue) => venue._id) } }] });
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      const priceFilter: Record<string, number> = {};
      if (query.minPrice !== undefined) priceFilter.$gte = Math.round(query.minPrice * 100);
      if (query.maxPrice !== undefined) priceFilter.$lte = Math.round(query.maxPrice * 100);
      const matchingTickets = await TicketTypeModel.find({ priceMinor: priceFilter }).distinct("eventId");
      filter._id = { $in: matchingTickets as Types.ObjectId[] };
    }
    const total = await EventModel.countDocuments(filter);
    let sortPriceById: Map<string, number> | undefined;
    let events: Array<Record<string, any>>;
    if (query.sort === "price-asc" || query.sort === "price-desc") {
      const order = query.sort === "price-asc" ? 1 : -1;
      const ordered = await EventModel.aggregate([
        { $match: filter },
        { $lookup: { from: TicketTypeModel.collection.name, localField: "_id", foreignField: "eventId", as: "ticketTypes" } },
        { $addFields: { sortPriceMinor: { $ifNull: [{ $min: "$ticketTypes.priceMinor" }, 0] } } },
        { $sort: { sortPriceMinor: order, startsAt: 1, _id: 1 } },
        { $skip: (query.page - 1) * query.limit },
        { $limit: query.limit },
        { $project: { _id: 1, sortPriceMinor: 1 } },
      ]);
      const ids = ordered.map((row) => row._id as Types.ObjectId);
      sortPriceById = new Map(ordered.map((row) => [row._id.toString(), row.sortPriceMinor as number]));
      const documents = await EventModel.find({ _id: { $in: ids } }).populate("categoryId", "name slug").populate("venueId", "name address city country timezone").populate("organizerId", "name email").lean();
      const byId = new Map(documents.map((event) => [event._id.toString(), event]));
      events = ids.map((id) => byId.get(id.toString())).filter((event): event is NonNullable<typeof event> => Boolean(event));
    } else {
      const sort: Record<string, 1 | -1> = query.sort === "newest" ? { createdAt: -1, _id: -1 } : { startsAt: 1, _id: 1 };
        events = await EventModel.find(filter).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).populate("categoryId", "name slug").populate("venueId", "name address city country timezone").populate("organizerId", "name email").lean() as unknown as Array<Record<string, any>>;
    }
    const ids = events.map((event) => event._id as Types.ObjectId);
    const prices = await currentPrices(ids);
    const pageRows = events.map((event) => ({ event, price: sortPriceById?.get(event._id.toString()) ?? prices.get(event._id.toString()) ?? 0 }));
    return {
      data: pageRows.map(({ event, price }) => this.dtoFromPopulated(event, price)),
      pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
    };
  }

  private dtoFromPopulated(value: Record<string, any>, ticketPriceMinor: number) {
    const category = value.categoryId;
    const venue = value.venueId;
    return {
      id: value._id.toString(), code: value.code, title: value.title, description: value.description, bannerUrl: value.bannerUrl ?? "",
      startsAt: value.startsAt, endsAt: value.endsAt, eventDate: value.startsAt, status: value.status, approvalStatus: value.approvalStatus ?? value.status, publicationStatus: value.publicationStatus ?? (value.status === "APPROVED" ? "PUBLISHED" : "UNPUBLISHED"), rejectionReason: value.rejectionReason ?? "", featured: value.featured,
      category: category?.name ?? "", categoryId: category?._id?.toString(), venue: { id: venue?._id?.toString(), name: venue?.name ?? "", address: venue?.address ?? "", city: venue?.city ?? "", country: venue?.country ?? "", timezone: venue?.timezone ?? "" },
      city: venue?.city ?? "", address: venue?.address ?? "", ticketPriceMinor, ticketPrice: ticketPriceMinor / 100,
      capacity: value.capacity, totalSeats: value.capacity, availableSeats: value.availableSeats, reservedSeats: value.reservedSeats, soldSeats: value.soldSeats,
      createdBy: (value.createdBy ?? value.organizerId?._id ?? value.organizerId).toString(), organizerId: (value.organizerId?._id ?? value.organizerId).toString(), createdAt: value.createdAt, updatedAt: value.updatedAt,
      isPast: new Date(value.endsAt).getTime() <= Date.now(), isSoldOut: value.availableSeats <= 0,
    };
  }

  async get(id: string, admin = false, ownerId?: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const event = await EventModel.findById(id).populate("categoryId", "name slug").populate("venueId", "name address city country timezone").populate("organizerId", "name email").lean();
    const eventOrganizerId = (event?.organizerId as unknown as { _id?: Types.ObjectId })?._id?.toString() ?? event?.organizerId?.toString();
    const publicEvent = Boolean(event && ["APPROVED", "PUBLISHED"].includes(event.status) && event.approvalStatus === "APPROVED" && event.publicationStatus === "PUBLISHED");
    if (!event || (ownerId && eventOrganizerId !== ownerId) || (!admin && !ownerId && !publicEvent)) throw new HttpError(404, "Event not found");
    const prices = await currentPrices([event._id]);
    return this.dtoFromPopulated(event, prices.get(event._id.toString()) ?? 0);
  }

  async update(id: string, input: UpdateEventInput, ownerId?: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const session = await mongoose.startSession();
    try {
      const holder: { updated?: EventDoc } = {};
      await session.withTransaction(async () => {
        const event = await EventModel.findOne({ _id: id, ...(ownerId ? { organizerId: ownerId, status: { $in: ["DRAFT", "REJECTED"] } } : {}) }).session(session);
        if (!event) throw new HttpError(404, "Event not found");
        const ticketTypes = await TicketTypeModel.find({ eventId: event._id }).sort({ createdAt: 1 }).session(session);
        const reserved = ticketTypes.reduce((total, ticket) => total + ticket.reservedCount, 0);
        const sold = ticketTypes.reduce((total, ticket) => total + ticket.soldCount, 0);
        const targetCapacity = input.totalSeats ?? event.capacity;
        if (targetCapacity < reserved + sold) throw new HttpError(409, "Capacity cannot be lower than seats already reserved or sold");
        if (input.categoryId) {
          const category = await EventCategoryModel.findOne({ _id: input.categoryId, active: true }).session(session);
          if (!category) throw new HttpError(400, "Select an active event category");
          event.categoryId = category._id;
        }
        if (input.venue) {
          const venue = await VenueModel.findByIdAndUpdate(event.venueId, { $set: input.venue }, { returnDocument: "after", runValidators: true, session });
          if (venue) event.venueId = venue._id;
          else { const [createdVenue] = await VenueModel.create([input.venue], { session }); event.venueId = createdVenue._id; }
        }
        if (input.code !== undefined) event.code = input.code;
        if (input.title !== undefined) event.title = input.title;
        if (input.description !== undefined) event.description = input.description;
        if (input.bannerUrl !== undefined) event.bannerUrl = input.bannerUrl || undefined;
        if (input.startsAt !== undefined) event.startsAt = input.startsAt;
        if (input.endsAt !== undefined) event.endsAt = input.endsAt;
        if (event.endsAt <= event.startsAt) throw new HttpError(400, "End time must be after start time");
        if (ownerId) {
          event.status = "DRAFT"; event.approvalStatus = "DRAFT"; event.publicationStatus = "UNPUBLISHED";
          event.rejectionReason = undefined; event.reviewedAt = undefined; event.reviewedBy = undefined; event.publishedAt = undefined;
        }
        if (input.featured !== undefined) event.featured = input.featured;
        if (ticketTypes.length === 0) throw new HttpError(409, "Event has no ticket inventory");
        const delta = targetCapacity - event.capacity;
        if (delta > 0) {
          ticketTypes[0].capacity += delta;
          ticketTypes[0].availableCount += delta;
          await ticketTypes[0].save({ session });
        } else if (delta < 0) {
          let reduceBy = -delta;
          for (const ticket of [...ticketTypes].sort((a, b) => b.availableCount - a.availableCount)) {
            const reduction = Math.min(reduceBy, ticket.availableCount);
            ticket.capacity -= reduction;
            ticket.availableCount -= reduction;
            reduceBy -= reduction;
            await ticket.save({ session });
            if (reduceBy === 0) break;
          }
          if (reduceBy > 0) throw new HttpError(409, "Capacity cannot be lower than seats already reserved or sold");
        }
        if (input.ticketPrice !== undefined) {
          ticketTypes[0].priceMinor = Math.round(input.ticketPrice * 100);
          await ticketTypes[0].save({ session });
        }
        event.capacity = targetCapacity;
        event.reservedSeats = reserved;
        event.soldSeats = sold;
        event.availableSeats = ticketTypes.reduce((total, ticket) => total + ticket.availableCount, 0);
        holder.updated = await event.save({ session });
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      const updated = holder.updated;
      if (!updated) throw new Error("Event update transaction returned no event");
      const prices = await currentPrices([updated._id]);
      return eventDto(updated, prices);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new HttpError(409, "An event with this code already exists");
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Event management requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally { await session.endSession(); }
  }

  async addSeats(id: string, quantity: number) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const session = await mongoose.startSession();
    try {
      const holder: { event?: EventDoc } = {};
      await session.withTransaction(async () => {
        const event = await EventModel.findByIdAndUpdate(id, { $inc: { capacity: quantity, availableSeats: quantity } }, { returnDocument: "after", runValidators: true, session });
        if (!event) throw new HttpError(404, "Event not found");
        holder.event = event;
        const ticket = await TicketTypeModel.findOneAndUpdate({ eventId: id, kind: "STANDARD" }, { $inc: { capacity: quantity, availableCount: quantity } }, { returnDocument: "after", runValidators: true, session });
        if (!ticket) throw new HttpError(409, "Event has no standard ticket inventory");
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      const result = holder.event;
      if (!result) throw new Error("Seat update transaction returned no event");
      return eventDto(result, await currentPrices([result._id]));
    } catch (error) {
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Event management requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally { await session.endSession(); }
  }

  async remove(id: string, ownerId?: string) {
    if (!Types.ObjectId.isValid(id)) throw new HttpError(404, "Event not found");
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const event = await EventModel.findOne({ _id: id, ...(ownerId ? { organizerId: ownerId, status: { $in: ["DRAFT", "REJECTED"] } } : {}) }).session(session);
        if (!event) throw new HttpError(404, "Event not found");
        if (await BookingModel.exists({ eventId: event._id, status: { $in: ["PENDING", "CONFIRMED"] } }).session(session)) throw new HttpError(409, "Events with active bookings cannot be deleted");
        await SeatModel.deleteMany({ eventId: event._id }, { session });
        await TicketTypeModel.deleteMany({ eventId: event._id }, { session });
        await EventModel.deleteOne({ _id: event._id }, { session });
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    } catch (error) {
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Event management requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally { await session.endSession(); }
  }

  async categories() {
    return EventCategoryModel.aggregate([
      { $match: { active: true } },
      { $lookup: { from: "events", localField: "_id", foreignField: "categoryId", as: "events" } },
      { $project: { id: { $toString: "$_id" }, name: 1, slug: 1, eventCount: { $size: "$events" } } },
      { $sort: { eventCount: -1, name: 1 } },
    ]);
  }
}
