import { describe, expect, it } from "vitest";
import { changePasswordFormSchema } from "./authSchemas";

describe("Admin password change validation", () => {
  it("requires the current password, a 12-character new password and matching confirmation", () => {
    expect(changePasswordFormSchema.safeParse({ currentPassword: "", newPassword: "short", confirmPassword: "different" }).success).toBe(false);
    expect(changePasswordFormSchema.safeParse({ currentPassword: "current-password", newPassword: "New-secure-password-42", confirmPassword: "New-secure-password-42" }).success).toBe(true);
  });

  it("rejects passwords exceeding bcrypt's UTF-8 byte limit", () => {
    const longUtf8Password = "é".repeat(40);
    const result = changePasswordFormSchema.safeParse({ currentPassword: "current-password", newPassword: longUtf8Password, confirmPassword: longUtf8Password });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some(({ message }) => message.includes("bcrypt"))).toBe(true);
  });
});
