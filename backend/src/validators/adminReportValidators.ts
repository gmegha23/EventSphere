import { z } from "zod";
import { dateOnlySchema, validateReportingRange } from "./adminDashboardValidators.ts";

const paging = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const search = z.string().trim().max(160).optional();

export const adminEventReportQuerySchema = z.object({
  from: dateOnlySchema, to: dateOnlySchema, q: search, ...paging,
}).strict().superRefine(validateReportingRange);

export const adminOrganizerReportQuerySchema = z.object({
  from: dateOnlySchema, to: dateOnlySchema, q: search,
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(), ...paging,
}).strict().superRefine(validateReportingRange);

export const adminRevenueReportQuerySchema = z.object({ from: dateOnlySchema, to: dateOnlySchema }).strict().superRefine(validateReportingRange);

export type AdminEventReportQuery = z.infer<typeof adminEventReportQuerySchema>;
export type AdminOrganizerReportQuery = z.infer<typeof adminOrganizerReportQuerySchema>;
