import { z } from "zod";

export const createBookingSchema = z.object({
  eventId: z.string().regex(/^[a-f\d]{24}$/i, "eventId must be a valid event id"),
  ticketQuantity: z.number().int().safe().min(1).max(1000),
}).strict();
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
