import "dotenv/config";
process.env.JWT_SECRET ??= "phase2-test-secret-with-at-least-thirty-two-characters";
import request from "supertest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { UserModel } from "../src/models/User.ts";
import { OrganizerProfileModel } from "../src/models/OrganizerProfile.ts";
import { AuthService } from "../src/services/authService.ts";
import { authenticateToken } from "../src/middleware/authMiddleware.ts";
import { requireApprovedOrganizer, requireRole } from "../src/middleware/roleMiddleware.ts";
import express from "express";
import { HttpError } from "../src/utils/httpError.ts";
import { resolveLoginRateLimitSettings } from "../src/routes/authRoutes.ts";

const mongoEnabled = Boolean(process.env.MONGODB_URI);
const prefix = `phase2-${Date.now()}-`;
const sentResetLinks: string[] = [];
const app = createApp({ deliverPasswordReset: async (_email: string, url: string) => { sentResetLinks.push(url); } });

describe("login rate-limit environment settings", () => {
  test("development uses its separate bounded limit and production clamps to ten", () => {
    expect(resolveLoginRateLimitSettings({ NODE_ENV: "development", LOGIN_RATE_LIMIT_MAX: "2", LOGIN_RATE_LIMIT_DEV_MAX: "80" })).toEqual({ windowMs: 15 * 60 * 1000, limit: 80 });
    expect(resolveLoginRateLimitSettings({ NODE_ENV: "production", LOGIN_RATE_LIMIT_MAX: "500", LOGIN_RATE_LIMIT_DEV_MAX: "800" })).toEqual({ windowMs: 15 * 60 * 1000, limit: 10 });
    expect(resolveLoginRateLimitSettings({ NODE_ENV: "production", LOGIN_RATE_LIMIT_MAX: "4" })).toEqual({ windowMs: 15 * 60 * 1000, limit: 4 });
  });

  test("development allows repeated local account tests while failed attempts remain counted by IP", async () => {
    const original = { nodeEnv: process.env.NODE_ENV, prodMax: process.env.LOGIN_RATE_LIMIT_MAX, devMax: process.env.LOGIN_RATE_LIMIT_DEV_MAX };
    process.env.NODE_ENV = "development";
    process.env.LOGIN_RATE_LIMIT_MAX = "2";
    process.env.LOGIN_RATE_LIMIT_DEV_MAX = "12";
    try {
      const authService = { login: async () => { throw new HttpError(401, "Invalid email or password"); } } as never;
      const localApp = createApp({ authService });
      for (let attempt = 0; attempt < 12; attempt++) {
        const response = await request(localApp).post("/api/auth/login").send({ email: `account-${attempt}@example.test`, password: "bad" });
        expect(response.status).toBe(401);
      }
      const limited = await request(localApp).post("/api/auth/login").send({ email: "another-account@example.test", password: "bad" });
      expect(limited.status).toBe(429);
      expect(limited.body.retryAt).toEqual(expect.any(String));
    } finally {
      if (original.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = original.nodeEnv;
      if (original.prodMax === undefined) delete process.env.LOGIN_RATE_LIMIT_MAX; else process.env.LOGIN_RATE_LIMIT_MAX = original.prodMax;
      if (original.devMax === undefined) delete process.env.LOGIN_RATE_LIMIT_DEV_MAX; else process.env.LOGIN_RATE_LIMIT_DEV_MAX = original.devMax;
    }
  });

  test("production keeps the strict ten-attempt limit and returns retry timing", async () => {
    const original = { nodeEnv: process.env.NODE_ENV, prodMax: process.env.LOGIN_RATE_LIMIT_MAX, devMax: process.env.LOGIN_RATE_LIMIT_DEV_MAX };
    process.env.NODE_ENV = "production";
    process.env.LOGIN_RATE_LIMIT_MAX = "500";
    process.env.LOGIN_RATE_LIMIT_DEV_MAX = "800";
    try {
      const authService = { login: async () => { throw new HttpError(401, "Invalid email or password"); } } as never;
      const productionApp = createApp({ authService });
      for (let attempt = 0; attempt < 10; attempt++) {
        const response = await request(productionApp).post("/api/auth/login").send({ email: "user@example.test", password: "bad" });
        expect(response.status).toBe(401);
      }
      const limited = await request(productionApp).post("/api/auth/login").send({ email: "user@example.test", password: "bad" });
      expect(limited.status).toBe(429);
      expect(limited.headers["retry-after"]).toMatch(/^\d+$/);
      expect(new Date(limited.body.retryAt).getTime()).toBeGreaterThan(Date.now());
      expect(limited.body.retryAfterSeconds).toBeGreaterThan(0);
    } finally {
      if (original.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = original.nodeEnv;
      if (original.prodMax === undefined) delete process.env.LOGIN_RATE_LIMIT_MAX; else process.env.LOGIN_RATE_LIMIT_MAX = original.prodMax;
      if (original.devMax === undefined) delete process.env.LOGIN_RATE_LIMIT_DEV_MAX; else process.env.LOGIN_RATE_LIMIT_DEV_MAX = original.devMax;
    }
  });
});

function cookiesFrom(response: request.Response): string[] {
  return ((response.headers["set-cookie"] as unknown as string[]) ?? []).map((cookie) => cookie.split(";")[0]);
}
function cookieNamed(cookies: string[], name: string): string {
  const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Missing ${name} cookie`);
  return cookie;
}
function csrfValue(cookie: string): string { return decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)); }

(mongoEnabled ? describe : describe.skip)("MongoDB authentication and role access", () => {
  beforeAll(async () => { await connectDatabase(); });
  afterAll(async () => {
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
    await OrganizerProfileModel.deleteMany({ displayName: new RegExp(`^${prefix}`) });
    await disconnectDatabase();
  });

  test("registers a customer with a bcrypt hash and safe response", async () => {
    const email = `${prefix}customer@example.test`;
    const response = await request(app).post("/api/auth/register").send({ name: "Customer Name", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" });
    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ name: "Customer Name", email, role: "CUSTOMER" });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.user.refreshTokenHash).toBeUndefined();
    expect(response.body.accessToken).toEqual(expect.any(String));
    const saved = await UserModel.findOne({ email }).select("+passwordHash");
    expect(saved?.passwordHash).not.toBe("Secur3-passphrase");
    expect(await bcrypt.compare("Secur3-passphrase", saved!.passwordHash)).toBe(true);
    expect(response.headers["set-cookie"]).toEqual(expect.arrayContaining([expect.stringContaining("eventsphere_refresh="), expect.stringContaining("HttpOnly")]));
  });

  test("rejects duplicate email and public ADMIN role registration", async () => {
    const body = { name: "Duplicate", email: `${prefix}duplicate@example.test`, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" };
    expect((await request(app).post("/api/auth/register").send(body)).status).toBe(201);
    expect((await request(app).post("/api/auth/register").send(body)).status).toBe(409);
    expect((await request(app).post("/api/auth/register").send({ ...body, email: `${prefix}forged@example.test`, role: "ADMIN" })).status).toBe(400);
    expect(await UserModel.exists({ email: `${prefix}forged@example.test` })).toBeNull();
  });

  test("valid login returns an access token and stores only a refresh-token hash", async () => {
    const email = `${prefix}login@example.test`;
    await request(app).post("/api/auth/register").send({ name: "Login User", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" });
    const response = await request(app).post("/api/auth/login").send({ email, password: "Secur3-passphrase" });
    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(response.body.accessToken).toEqual(expect.any(String));
    const saved = await UserModel.findOne({ email }).select("+refreshTokenHash");
    expect(saved?.refreshTokenHash).toEqual(expect.any(String));
    expect(saved?.refreshTokenHash).not.toBe(cookieNamed(cookiesFrom(response), "eventsphere_refresh").split("=")[1]);
    expect((await request(app).post("/api/auth/login").send({ email, password: "wrong-password" })).status).toBe(401);
  });

  test("refresh rotates the opaque token; logout revokes it and requires CSRF", async () => {
    const email = `${prefix}rotate@example.test`;
    await request(app).post("/api/auth/register").send({ name: "Rotate User", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" });
    const login = await request(app).post("/api/auth/login").send({ email, password: "Secur3-passphrase" });
    const oldCookies = cookiesFrom(login);
    const refresh = cookieNamed(oldCookies, "eventsphere_refresh");
    const csrf = cookieNamed(oldCookies, "eventsphere_csrf");
    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", oldCookies.join("; ")).set("X-CSRF-Token", csrfValue(csrf));
    expect(rotated.status).toBe(200);
    const newCookies = cookiesFrom(rotated);
    expect(cookieNamed(newCookies, "eventsphere_refresh")).not.toBe(refresh);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", oldCookies.join("; ")).set("X-CSRF-Token", csrfValue(csrf))).status).toBe(401);
    expect((await request(app).post("/api/auth/logout").set("Cookie", newCookies.join("; "))).status).toBe(403);
    const newCsrf = cookieNamed(newCookies, "eventsphere_csrf");
    expect((await request(app).post("/api/auth/logout").set("Cookie", newCookies.join("; ")).set("X-CSRF-Token", csrfValue(newCsrf))).status).toBe(204);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", newCookies.join("; ")).set("X-CSRF-Token", csrfValue(newCsrf))).status).toBe(401);
  });

  test("organizer registration creates a pending profile and cannot publish until approved", async () => {
    const email = `${prefix}organizer@example.test`;
    const registered = await request(app).post("/api/auth/organizer/register").send({ name: "Organizer", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase", organizationName: `${prefix}Live Events`, bio: "Local organizer" });
    expect(registered.status).toBe(201);
    expect(registered.body.user.role).toBe("ORGANIZER");
    const profile = await OrganizerProfileModel.findOne({ userId: registered.body.user.id });
    expect(profile?.status).toBe("PENDING");

    const protectedApp = express();
    protectedApp.get("/publish", authenticateToken, requireRole("ORGANIZER"), requireApprovedOrganizer, (_req, res) => res.sendStatus(204));
    expect((await request(protectedApp).get("/publish").set("Authorization", `Bearer ${registered.body.accessToken}`)).status).toBe(403);
    await OrganizerProfileModel.updateOne({ _id: profile!._id }, { $set: { status: "APPROVED", approvedAt: new Date() } });
    expect((await request(protectedApp).get("/publish").set("Authorization", `Bearer ${registered.body.accessToken}`)).status).toBe(204);
  });

  test("/me returns the latest organizer approval decision after an Admin changes it", async () => {
    const email = `${prefix}status-refresh@example.test`;
    const registered = await request(app).post("/api/auth/organizer/register").send({ name: "Status Refresh", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase", organizationName: `${prefix}Status Refresh Org` });
    expect(registered.status).toBe(201);
    const profile = await OrganizerProfileModel.findOne({ userId: registered.body.user.id });
    expect(profile?.status).toBe("PENDING");

    await OrganizerProfileModel.updateOne({ _id: profile!._id }, { $set: { status: "APPROVED", approvedAt: new Date() } });
    const approved = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${registered.body.accessToken}`);
    expect(approved.body.user).toMatchObject({ role: "ORGANIZER", organizerStatus: "APPROVED" });

    await OrganizerProfileModel.updateOne({ _id: profile!._id }, { $set: { status: "REJECTED", rejectionReason: "Please provide event credentials." } });
    const rejected = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${registered.body.accessToken}`);
    expect(rejected.body.user).toMatchObject({ role: "ORGANIZER", organizerStatus: "REJECTED", rejectionReason: "Please provide event credentials." });
  });

  test("/me reads current MongoDB role; forged token role and unauthorized route are rejected", async () => {
    const email = `${prefix}role@example.test`;
    const registered = await request(app).post("/api/auth/register").send({ name: "Role User", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" });
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${registered.body.accessToken}`)).body.user.role).toBe("CUSTOMER");
    const guarded = express();
    guarded.get("/admin", authenticateToken, requireRole("ADMIN"), (_req, res) => res.sendStatus(204));
    const forged = jwt.sign({ ver: 0, role: "ADMIN" }, process.env.JWT_SECRET!, { algorithm: "HS256", subject: registered.body.user.id, issuer: "eventsphere-api", audience: "eventsphere-client", expiresIn: "5m" });
    expect((await request(guarded).get("/admin").set("Authorization", `Bearer ${forged}`)).status).toBe(403);
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
  });

  test("forgot/reset password uses one-time expiring reset token and revokes refresh sessions", async () => {
    const email = `${prefix}reset@example.test`;
    await request(app).post("/api/auth/register").send({ name: "Reset User", email, password: "Secur3-passphrase", confirmPassword: "Secur3-passphrase" });
    const login = await request(app).post("/api/auth/login").send({ email, password: "Secur3-passphrase" });
    const oldCookies = cookiesFrom(login);
    const forgot = await request(app).post("/api/auth/forgot-password").send({ email });
    expect(forgot.status).toBe(200);
    expect(forgot.body.message).toMatch(/if the account exists/i);
    expect(sentResetLinks).toHaveLength(1);
    const resetToken = new URL(sentResetLinks.at(-1)!).searchParams.get("token");
    expect(resetToken).toBeTruthy();
    expect((await request(app).post("/api/auth/reset-password").send({ token: resetToken, password: "N3w-secure-pass", confirmPassword: "N3w-secure-pass" })).status).toBe(200);
    expect((await request(app).post("/api/auth/reset-password").send({ token: resetToken, password: "Another-secure-pass", confirmPassword: "Another-secure-pass" })).status).toBe(400);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", oldCookies.join("; ")).set("X-CSRF-Token", csrfValue(cookieNamed(oldCookies, "eventsphere_csrf")))).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email, password: "N3w-secure-pass" })).status).toBe(200);
  });
  test("rejects expired access tokens", async () => {
    const user = await UserModel.create({ email: `${prefix}expired@example.test`, name: "Expired", passwordHash: await bcrypt.hash("Secur3-passphrase", 10), role: "CUSTOMER" });
    const expired = jwt.sign({ ver: 0 }, process.env.JWT_SECRET!, { algorithm: "HS256", subject: user._id.toString(), issuer: "eventsphere-api", audience: "eventsphere-client", expiresIn: -1 });
    expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${expired}`)).status).toBe(401);
  });

  test("admin seeding hashes credentials and is idempotent", async () => {
    const service = new AuthService();
    const email = `${prefix}admin@example.test`;
    expect(await service.seedAdmin(email, "Secur3-admin-passphrase")).toBe(true);
    expect(await service.seedAdmin(email, "Secur3-admin-passphrase")).toBe(false);
    const saved = await UserModel.findOne({ email }).select("+passwordHash");
    expect(saved?.role).toBe("ADMIN");
    expect(await bcrypt.compare("Secur3-admin-passphrase", saved!.passwordHash)).toBe(true);
  });

  test("admin seeding promotes an existing customer in place without creating a duplicate", async () => {
    const service = new AuthService();
    const email = `${prefix}promoted-admin@example.test`;
    const originalHash = await bcrypt.hash("Original-customer-pass", 10);
    const customer = await UserModel.create({ email, name: "Existing Customer", passwordHash: originalHash, role: "CUSTOMER" });

    expect(await service.seedAdmin(email, "Secur3-admin-passphrase")).toBe(true);
    expect(await service.seedAdmin(email, "Secur3-admin-passphrase")).toBe(false);

    const users = await UserModel.find({ email }).select("+passwordHash");
    expect(users).toHaveLength(1);
    expect(users[0]._id.toString()).toBe(customer._id.toString());
    expect(users[0].role).toBe("ADMIN");
    expect(users[0].passwordHash).not.toBe("Secur3-admin-passphrase");
    expect(await bcrypt.compare("Secur3-admin-passphrase", users[0].passwordHash)).toBe(true);
    expect(users[0].tokenVersion).toBe(1);
  });

  test("login limiter blocks repeated attempts", async () => {
    const limited = createApp({ loginLimit: 2 });
    const first = await request(limited).post("/api/auth/login").send({ email: `${prefix}limit@example.test`, password: "bad" });
    const second = await request(limited).post("/api/auth/login").send({ email: `${prefix}limit@example.test`, password: "bad" });
    const third = await request(limited).post("/api/auth/login").send({ email: `${prefix}limit@example.test`, password: "bad" });
    expect([first.status, second.status]).toEqual([401, 401]);
    expect(third.status).toBe(429);
  });
});
