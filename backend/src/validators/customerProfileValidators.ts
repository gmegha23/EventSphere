import { z } from "zod";

const passwordSchema = z.string().min(12, "Password must contain at least 12 characters").max(72, "Password is too long for bcrypt")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long for bcrypt");

export const updateProfileNameSchema = z.object({ name: z.string().trim().min(2, "Name must contain at least 2 characters").max(120, "Name is too long") }).strict();
export const updateCustomerProfileSchema = updateProfileNameSchema;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(256),
  newPassword: passwordSchema,
  confirmPassword: z.string().min(1, "Confirm your new password"),
}).strict().superRefine((value, ctx) => {
  if (value.newPassword !== value.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords must match" });
});
export const changeCustomerPasswordSchema = changePasswordSchema;
