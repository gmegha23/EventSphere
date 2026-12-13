import { z } from "zod";

export const updateOrganizerProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  organizationName: z.string().trim().min(2).max(160).optional(),
  about: z.string().trim().max(4000).optional(),
  website: z.union([z.string().trim().url().max(2048), z.literal("")]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one profile field to update");

export type UpdateOrganizerProfileInput = z.infer<typeof updateOrganizerProfileSchema>;
