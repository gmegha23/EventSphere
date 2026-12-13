import { z } from "zod";

export const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Expected a valid calendar date");

export function validateReportingRange({ from, to }: { from: string; to: string }, context: z.RefinementCtx) {
  const start = new Date(`${from}T00:00:00.000Z`).getTime();
  const endExclusive = new Date(`${to}T00:00:00.000Z`).getTime() + 86_400_000;
  if (start > endExclusive - 86_400_000) {
    context.addIssue({ code: "custom", path: ["from"], message: "The start date must be before or equal to the end date" });
  }
  if (endExclusive - start > 366 * 86_400_000) {
    context.addIssue({ code: "custom", path: ["to"], message: "The reporting range cannot exceed 366 days" });
  }
}

export const adminDashboardQuerySchema = z.object({ from: dateOnlySchema, to: dateOnlySchema }).strict().superRefine(validateReportingRange);

export type AdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;
