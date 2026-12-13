import { z } from "zod";

export const adminCustomerListSchema = z.object({
  q: z.string().trim().max(160).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const adminCustomerIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid customer id");

export type AdminCustomerListQuery = z.infer<typeof adminCustomerListSchema>;
