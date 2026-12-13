import { z } from "zod";

export const adminBookingListSchema = z.object({
  q: z.string().trim().max(160).optional(),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "EXPIRED"]).optional(),
  eventId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine((query) => !query.from || !query.to || query.from <= query.to, {
  message: "The start date must be before or equal to the end date",
  path: ["from"],
});

export const adminBookingIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid booking id");

export type AdminBookingListQuery = z.infer<typeof adminBookingListSchema>;
