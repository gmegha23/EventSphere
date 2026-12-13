import { z } from "zod";

const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const passwordSchema = z.string().min(12, "Password must contain at least 12 characters").max(72, "Password is too long for bcrypt").refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long for bcrypt");

function confirmPassword<T extends { password: string; confirmPassword: string }>(schema: z.ZodType<T>) {
  return schema.superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords must match" });
  });
}

export const customerRegisterSchema = confirmPassword(z.object({
  name: z.string().trim().min(2).max(120), email: emailSchema, password: passwordSchema,
  confirmPassword: z.string().min(1),
}).strict());

export const organizerRegisterSchema = confirmPassword(z.object({
  name: z.string().trim().min(2).max(120), email: emailSchema, password: passwordSchema,
  confirmPassword: z.string().min(1), organizationName: z.string().trim().min(2).max(160),
  bio: z.string().trim().max(4000).optional(), website: z.string().trim().url().max(2048).optional().or(z.literal("")),
}).strict());

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(256) }).strict();
export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
export const resetPasswordSchema = z.object({ token: z.string().min(32).max(256), password: passwordSchema, confirmPassword: z.string().min(1) }).strict().superRefine((value, ctx) => {
  if (value.password !== value.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords must match" });
});

export type CustomerRegisterInput = z.infer<typeof customerRegisterSchema>;
export type OrganizerRegisterInput = z.infer<typeof organizerRegisterSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;