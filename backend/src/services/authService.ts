import { randomBytes } from "node:crypto";
import mongoose, { type HydratedDocument } from "mongoose";
import { UserModel, type User } from "../models/User.ts";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import { signAccessToken } from "../utils/jwt.ts";
import { createOpaqueToken, hashOpaqueToken } from "../utils/tokens.ts";
import { hashPassword, verifyPassword } from "../utils/password.ts";
import { HttpError } from "../utils/httpError.ts";
import { sendPasswordResetEmail } from "./emailService.ts";
import type { CustomerRegisterInput, LoginInput, OrganizerRegisterInput } from "../validators/authValidators.ts";

export interface SafeUser { id: string; name: string; email: string; role: User["role"]; organizerStatus?: "PENDING" | "APPROVED" | "REJECTED"; rejectionReason?: string; }
export interface AuthSession { user: SafeUser; accessToken: string; refreshToken: string; csrfToken: string; }
export interface AuthServiceOptions { deliverPasswordReset?: (email: string, url: string) => Promise<void>; canDeliverPasswordReset?: boolean; }
export interface ChangeCustomerPasswordInput { currentPassword: string; newPassword: string; }

function refreshDays(): number { const days = Number(process.env.REFRESH_TOKEN_DAYS ?? 30); if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error("REFRESH_TOKEN_DAYS must be from 1 to 90"); return days; }

function safeUser(user: HydratedDocument<User>, organizerStatus?: SafeUser["organizerStatus"], rejectionReason?: string): SafeUser {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role, ...(organizerStatus ? { organizerStatus } : {}), ...(rejectionReason ? { rejectionReason } : {}) };
}

export class AuthService {
  private readonly deliverPasswordReset: (email: string, url: string) => Promise<void>;
  private readonly canDeliverPasswordReset: boolean;
  constructor(options: AuthServiceOptions = {}) {
    this.deliverPasswordReset = options.deliverPasswordReset ?? sendPasswordResetEmail;
    this.canDeliverPasswordReset = options.canDeliverPasswordReset ?? Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_FROM);
  }

  private async issueSession(user: HydratedDocument<User>): Promise<AuthSession> {
    const refreshToken = createOpaqueToken();
    const csrfToken = createOpaqueToken();
    const expiresAt = new Date(Date.now() + refreshDays() * 24 * 60 * 60 * 1000);
    user.refreshTokenHash = hashOpaqueToken(refreshToken);
    user.refreshTokenExpiresAt = expiresAt;
    await user.save();
    const profile = user.role === "ORGANIZER" ? await OrganizerProfileModel.findOne({ userId: user._id }).select("status rejectionReason") : null;
    return { user: safeUser(user, profile?.status, profile?.rejectionReason), accessToken: signAccessToken(user), refreshToken, csrfToken };
  }

  async registerCustomer(input: CustomerRegisterInput): Promise<AuthSession> {
    try {
      const user = await UserModel.create({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password), role: "CUSTOMER" });
      return this.issueSession(user);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new HttpError(409, "An account with this email already exists");
      throw error;
    }
  }

  async registerOrganizer(input: OrganizerRegisterInput): Promise<AuthSession> {
    const session = await mongoose.startSession();
    try {
      const passwordHash = await hashPassword(input.password);
      const refreshToken = createOpaqueToken();
      const csrfToken = createOpaqueToken();
      const refreshTokenExpiresAt = new Date(Date.now() + refreshDays() * 24 * 60 * 60 * 1000);
      let createdUser: HydratedDocument<User> | undefined;
      await session.withTransaction(async () => {
        const [user] = await UserModel.create([{
          name: input.name, email: input.email, passwordHash, role: "ORGANIZER",
          refreshTokenHash: hashOpaqueToken(refreshToken), refreshTokenExpiresAt,
        }], { session });
        await OrganizerProfileModel.create([{
          userId: user._id, displayName: input.organizationName, bio: input.bio || undefined,
          website: input.website || undefined, organizationName: input.organizationName, status: "PENDING",
        }], { session });
        createdUser = user;
      }, { readPreference: "primary", readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      if (!createdUser) throw new Error("Organizer registration transaction returned no user");
      return { user: safeUser(createdUser, "PENDING"), accessToken: signAccessToken(createdUser), refreshToken, csrfToken };
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new HttpError(409, "An account with this email already exists");
      if (error instanceof Error && /Transaction numbers are only allowed|replica set/i.test(error.message)) throw new HttpError(503, "Organizer registration requires MongoDB transactions; configure Atlas or a local replica set");
      throw error;
    } finally {
      await session.endSession();
    }
  }

  async login(input: LoginInput): Promise<AuthSession> {
    const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
    const passwordValid = await verifyPassword(input.password, user?.passwordHash);
    if (!user || !passwordValid) throw new HttpError(401, "Invalid email or password");
    if (user.isBlocked) throw new HttpError(403, "This account is disabled");
    return this.issueSession(user);
  }

  async refresh(refreshToken: string | undefined): Promise<AuthSession> {
    if (!refreshToken) throw new HttpError(401, "Refresh session is missing or expired");
    const nextRefreshToken = createOpaqueToken();
    const csrfToken = createOpaqueToken();
    const user = await UserModel.findOneAndUpdate(
      { refreshTokenHash: hashOpaqueToken(refreshToken), refreshTokenExpiresAt: { $gt: new Date() }, isBlocked: false },
      { $set: { refreshTokenHash: hashOpaqueToken(nextRefreshToken), refreshTokenExpiresAt: new Date(Date.now() + refreshDays() * 24 * 60 * 60 * 1000) } },
      { returnDocument: "after" },
    );
    if (!user) throw new HttpError(401, "Refresh session is missing or expired");
    const profile = user.role === "ORGANIZER" ? await OrganizerProfileModel.findOne({ userId: user._id }).select("status rejectionReason") : null;
    return { user: safeUser(user, profile?.status, profile?.rejectionReason), accessToken: signAccessToken(user), refreshToken: nextRefreshToken, csrfToken };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (!refreshToken) return;
    await UserModel.updateOne(
      { refreshTokenHash: hashOpaqueToken(refreshToken) },
      { $unset: { refreshTokenHash: 1, refreshTokenExpiresAt: 1 }, $inc: { tokenVersion: 1 } },
    );
  }

  async me(userId: string): Promise<SafeUser> {
    const user = await UserModel.findById(userId);
    if (!user || user.isBlocked) throw new HttpError(401, "Authentication is no longer valid");
    if (user.role !== "ORGANIZER") return safeUser(user);
    const profile = await OrganizerProfileModel.findOne({ userId: user._id });
    return safeUser(user, profile?.status ?? "PENDING", profile?.rejectionReason);
  }

  async customerProfile(userId: string): Promise<SafeUser & { registeredAt: string }> {
    const user = await UserModel.findById(userId);
    if (!user || user.isBlocked) throw new HttpError(401, "Authentication is no longer valid");
    if (user.role !== "CUSTOMER") throw new HttpError(403, "Customer access is required");
    return { ...safeUser(user), registeredAt: user.createdAt?.toISOString() ?? "" };
  }

  async adminProfile(userId: string): Promise<SafeUser & { registeredAt: string }> {
    const user = await UserModel.findOne({ _id: userId, role: "ADMIN", isBlocked: false });
    if (!user) throw new HttpError(404, "Admin profile not found");
    return { ...safeUser(user), registeredAt: user.createdAt?.toISOString() ?? "" };
  }

  async updateAdminProfile(userId: string, name: string): Promise<SafeUser & { registeredAt: string }> {
    const user = await UserModel.findOneAndUpdate(
      { _id: userId, role: "ADMIN", isBlocked: false }, { $set: { name } }, { returnDocument: "after", runValidators: true },
    );
    if (!user) throw new HttpError(404, "Admin profile not found");
    return { ...safeUser(user), registeredAt: user.createdAt?.toISOString() ?? "" };
  }

  async updateCustomerProfile(userId: string, name: string): Promise<SafeUser> {
    const user = await UserModel.findOneAndUpdate(
      { _id: userId, role: "CUSTOMER", isBlocked: false }, { $set: { name } }, { returnDocument: "after", runValidators: true },
    );
    if (!user) throw new HttpError(404, "Customer profile not found");
    return safeUser(user);
  }

  async changeCustomerPassword(userId: string, input: ChangeCustomerPasswordInput): Promise<AuthSession> {
    return this.changePasswordForRole(userId, input, "CUSTOMER");
  }

  async changeAdminPassword(userId: string, input: ChangeCustomerPasswordInput): Promise<AuthSession> {
    return this.changePasswordForRole(userId, input, "ADMIN");
  }

  private async changePasswordForRole(userId: string, input: ChangeCustomerPasswordInput, role: "CUSTOMER" | "ADMIN"): Promise<AuthSession> {
    const user = await UserModel.findOne({ _id: userId, role, isBlocked: false }).select("+passwordHash");
    if (!user) throw new HttpError(404, `${role === "ADMIN" ? "Admin" : "Customer"} profile not found`);
    if (!await verifyPassword(input.currentPassword, user.passwordHash)) throw new HttpError(400, "Current password is incorrect");
    const passwordHash = await hashPassword(input.newPassword);
    const updated = await UserModel.findOneAndUpdate(
      { _id: user._id, role, isBlocked: false, passwordHash: user.passwordHash },
      { $set: { passwordHash }, $unset: { refreshTokenHash: 1, refreshTokenExpiresAt: 1 }, $inc: { tokenVersion: 1 } },
      { returnDocument: "after" },
    );
    if (!updated) throw new HttpError(409, "Password changed in another request. Please try again.");
    // Issue a fresh session for the current browser after invalidating all previous tokens.
    return this.issueSession(updated);
  }

  async requestPasswordReset(email: string): Promise<void> {
    if (!this.canDeliverPasswordReset) throw new HttpError(503, "Password reset email is temporarily unavailable");
    const user = await UserModel.findOne({ email, isBlocked: false });
    if (!user) return;
    const token = createOpaqueToken();
    const minutes = Number(process.env.PASSWORD_RESET_TOKEN_MINUTES ?? 30);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Error("PASSWORD_RESET_TOKEN_MINUTES must be from 5 to 120");
    user.resetPasswordTokenHash = hashOpaqueToken(token);
    user.resetPasswordExpiresAt = new Date(Date.now() + minutes * 60 * 1000);
    await user.save();
    const baseUrl = (process.env.FRONTEND_URL ?? "http://localhost:5173").replace(/\/$/, "");
    try {
      await this.deliverPasswordReset(email, `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`);
    } catch {
      await UserModel.updateOne({ _id: user._id, resetPasswordTokenHash: hashOpaqueToken(token) }, { $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 } });
      console.error("Password reset email delivery failed");
    }
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await hashPassword(password);
    const result = await UserModel.findOneAndUpdate(
      { resetPasswordTokenHash: hashOpaqueToken(token), resetPasswordExpiresAt: { $gt: new Date() }, isBlocked: false },
      { $set: { passwordHash }, $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1, refreshTokenHash: 1, refreshTokenExpiresAt: 1 }, $inc: { tokenVersion: 1 } },
      { returnDocument: "after" },
    );
    if (!result) throw new HttpError(400, "Password reset token is invalid or expired");
  }

  async seedAdmin(email: string, password: string, name = "EventSphere Admin"): Promise<boolean> {
    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) throw new Error("Admin password must be 12 to 72 bytes");
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email: normalizedEmail });
    if (existing?.role === "ADMIN") return false;
    const passwordHash = await hashPassword(password);
    if (existing) {
      const promoted = await UserModel.findOneAndUpdate(
        { _id: existing._id, role: existing.role },
        { $set: { name, role: "ADMIN", passwordHash }, $inc: { tokenVersion: 1 } },
        { returnDocument: "after", runValidators: true },
      );
      if (promoted) return true;
      return this.seedAdmin(normalizedEmail, password, name);
    }
    try {
      await UserModel.create({ name, email: normalizedEmail, passwordHash, role: "ADMIN" });
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return this.seedAdmin(email, password, name);
      throw error;
    }
  }
}

export const authService = new AuthService();
export function generateAdminSeedPassword(): string { return randomBytes(32).toString("base64url"); }
