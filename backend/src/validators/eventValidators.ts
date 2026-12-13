import { z } from "zod";
import { EventStatuses } from "../models/types.ts";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Must be a valid MongoDB id");
const dateTime = z.string().datetime({ offset: true }).transform((value) => new Date(value));
const price = z.number().finite().min(0).max(10_000_000).refine((value) => Number.isSafeInteger(value * 100), "Price supports at most two decimal places");
const venue = z.object({ name: z.string().trim().min(2).max(180), address: z.string().trim().min(3).max(500), city: z.string().trim().min(2).max(100), country: z.string().trim().min(2).max(100), timezone: z.string().trim().min(1).max(100).default("Asia/Kolkata") }).strict();

export const createEventSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z\d_-]+$/i).transform((value) => value.toUpperCase()),
  title: z.string().trim().min(3).max(200), description: z.string().trim().min(1).max(20000),
  bannerUrl: z.string().trim().url().max(2048).optional().or(z.literal("")),
  categoryId: objectId, venue, startsAt: dateTime, endsAt: dateTime,
  ticketPrice: price, totalSeats: z.number().int().safe().min(1).max(1_000_000),
  status: z.enum(EventStatuses).default("DRAFT"), featured: z.boolean().default(false),
}).strict().superRefine((value, ctx) => {
  if (value.endsAt <= value.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after start time" });
});

export const updateEventSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z\d_-]+$/i).transform((value) => value.toUpperCase()),
  title: z.string().trim().min(3).max(200), description: z.string().trim().min(1).max(20000),
  bannerUrl: z.string().trim().url().max(2048).optional().or(z.literal("")),
  categoryId: objectId, venue, startsAt: dateTime, endsAt: dateTime,
  ticketPrice: price, totalSeats: z.number().int().safe().min(1).max(1_000_000),
  featured: z.boolean(),
}).partial().strict();

export const addSeatsSchema = z.object({ quantity: z.number().int().safe().min(1).max(1_000_000) }).strict();

export const eventQuerySchema = z.object({
  q: z.string().trim().max(200).optional(), search: z.string().trim().max(200).optional(),
  categoryId: objectId.optional(), category: z.string().trim().max(100).optional(), city: z.string().trim().max(100).optional(),
  from: dateTime.optional(), to: dateTime.optional(), minPrice: z.coerce.number().finite().min(0).max(10_000_000).optional(), maxPrice: z.coerce.number().finite().min(0).max(10_000_000).optional(),
  sort: z.enum(["upcoming", "price-asc", "price-desc", "newest"]).default("upcoming"), page: z.coerce.number().int().min(1).max(100_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(12),
  admin: z.enum(["true", "false"]).default("false"), featured: z.enum(["true", "false"]).optional(), status: z.enum(EventStatuses).optional(),
  organizer: z.string().trim().max(160).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) ctx.addIssue({ code: "custom", path: ["to"], message: "End date must be on or after start date" });
  if (value.minPrice !== undefined && value.maxPrice !== undefined && value.minPrice > value.maxPrice) ctx.addIssue({ code: "custom", path: ["maxPrice"], message: "Maximum price must be at least minimum price" });
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type EventQuery = z.infer<typeof eventQuerySchema>;
