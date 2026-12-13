import { z } from "zod";

const password = z.string().min(12, "Use at least 12 characters").max(72, "Password is too long");
const registrationBaseSchema = z.object({ name: z.string().trim().min(2, "Enter your full name"), email: z.string().trim().email("Enter a valid email"), password, confirmPassword: z.string().min(1, "Confirm your password") });
function matchingPasswords<T extends { password: string; confirmPassword: string }>(value: T, ctx: z.RefinementCtx) {
  if (value.password !== value.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords must match" });
}
export const loginFormSchema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Password is required") });
export const registrationFormSchema = registrationBaseSchema.superRefine(matchingPasswords);
export const organizerFormSchema = registrationBaseSchema.extend({ organizationName: z.string().trim().min(2, "Enter your organization name"), bio: z.string().max(4000).optional(), website: z.union([z.string().url("Enter a valid website"), z.literal("")]).optional() }).superRefine(matchingPasswords);
export const resetFormSchema = z.object({ password, confirmPassword: z.string().min(1, "Confirm your password") }).superRefine(matchingPasswords);
export const changePasswordFormSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: password.refine((value) => new TextEncoder().encode(value).length <= 72, "Password is too long for bcrypt"),
  confirmPassword: z.string().min(1, "Confirm your new password"),
}).superRefine((value, ctx) => {
  if (value.newPassword !== value.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords must match" });
});
export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegistrationFormValues = z.infer<typeof registrationFormSchema>;
export type OrganizerFormValues = z.infer<typeof organizerFormSchema>;
export type ResetFormValues = z.infer<typeof resetFormSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
