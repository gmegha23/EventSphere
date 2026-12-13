import "dotenv/config";
process.env.JWT_SECRET ??= "phase2-test-secret-with-at-least-thirty-two-characters";
import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcrypt";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { UserModel } from "../src/models/User.ts";
import { hashPassword } from "../src/utils/password.ts";
import { createOpaqueToken, hashOpaqueToken } from "../src/utils/tokens.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const isolatedMongoUri = (() => {
  if (!process.env.MONGODB_URI) return undefined;
  const uri = new URL(process.env.MONGODB_URI);
  uri.pathname = `/esadminprofile_${new mongoose.Types.ObjectId().toString().slice(-12)}`;
  return uri.toString();
})();
const enabled = Boolean(isolatedMongoUri);
const prefix = `admin-profile-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const csrfCookie = "eventsphere_csrf=admin-profile-csrf";
const csrf = (call: request.Test) => call.set("Cookie", csrfCookie).set("X-CSRF-Token", "admin-profile-csrf").set("Origin", "http://localhost:5173");
const currentPassword = "Current-admin-password-42";
let admin: InstanceType<typeof UserModel>;
let customer: InstanceType<typeof UserModel>;
let organizer: InstanceType<typeof UserModel>;
let adminToken = "";
let customerToken = "";
let organizerToken = "";
let initialPasswordHash = "";
let oldRefreshToken = "";

(enabled ? describe : describe.skip)("Admin profile and security API", () => {
  beforeAll(async () => { process.env.MONGODB_URI = isolatedMongoUri; await connectDatabase(); }, 60000);
  beforeEach(async () => {
    initialPasswordHash = await hashPassword(currentPassword);
    oldRefreshToken = createOpaqueToken();
    [admin, customer, organizer] = await UserModel.create([
      { name: "Admin Profile User", email: `${prefix}admin@example.test`, passwordHash: initialPasswordHash, role: "ADMIN", tokenVersion: 0, refreshTokenHash: hashOpaqueToken(oldRefreshToken), refreshTokenExpiresAt: new Date(Date.now() + 60_000) },
      { name: "Customer Profile User", email: `${prefix}customer@example.test`, passwordHash: initialPasswordHash, role: "CUSTOMER" },
      { name: "Organizer Profile User", email: `${prefix}organizer@example.test`, passwordHash: initialPasswordHash, role: "ORGANIZER" },
    ]);
    adminToken = signAccessToken(admin); customerToken = signAccessToken(customer); organizerToken = signAccessToken(organizer);
  });
  afterEach(async () => { await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) }); });
  afterAll(async () => { await disconnectDatabase(); });

  test("Admin can read safe profile fields and update only the name", async () => {
    const read = await request(app).get("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`);
    expect(read.status).toBe(200);
    expect(read.body.profile).toMatchObject({ id: admin.id, name: "Admin Profile User", email: admin.email, role: "ADMIN", registeredAt: expect.any(String) });
    expect(JSON.stringify(read.body)).not.toMatch(/passwordHash|refreshToken|tokenVersion|isBlocked/);

    const updated = await csrf(request(app).patch("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`)).send({ name: "Updated Admin Name" });
    expect(updated.status).toBe(200);
    expect(updated.body.profile).toMatchObject({ id: admin.id, name: "Updated Admin Name", email: admin.email, role: "ADMIN" });
    expect(await UserModel.findById(admin.id)).toMatchObject({ name: "Updated Admin Name", email: admin.email, role: "ADMIN" });
  });

  test("strict profile validation rejects email and role modification attempts", async () => {
    for (const body of [{ name: "Changed Email", email: "attacker@example.test" }, { name: "Changed Role", role: "CUSTOMER" }]) {
      expect((await csrf(request(app).patch("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`)).send(body)).status).toBe(400);
    }
    expect((await UserModel.findById(admin.id))?.email).toBe(admin.email);
    expect((await UserModel.findById(admin.id))?.role).toBe("ADMIN");
  });

  test("requires authentication and rejects Customer and Organizer access", async () => {
    expect((await request(app).get("/api/admin/profile")).status).toBe(401);
    for (const path of ["/api/admin/profile", "/api/admin/profile/password"]) {
      const send = path.endsWith("/password") ? request(app).patch(path).send({}) : request(app).patch(path).send({ name: "Not Admin" });
      expect((await send).status).toBe(401);
      const customerRequest = path.endsWith("/password") ? request(app).patch(path).send({}) : request(app).patch(path).send({ name: "Not Admin" });
      expect((await customerRequest.set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
      const organizerRequest = path.endsWith("/password") ? request(app).patch(path).send({}) : request(app).patch(path).send({ name: "Not Admin" });
      expect((await organizerRequest.set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
    }
  });

  test("rejects an incorrect current password without rotating sessions", async () => {
    const response = await csrf(request(app).patch("/api/admin/profile/password").set("Authorization", `Bearer ${adminToken}`)).send({ currentPassword: "wrong-current-password", newPassword: "New-admin-password-86", confirmPassword: "New-admin-password-86" });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Current password is incorrect");
    const unchanged = await UserModel.findById(admin.id).select("+passwordHash +refreshTokenHash");
    expect(unchanged?.passwordHash).toBe(initialPasswordHash);
    expect(unchanged?.refreshTokenHash).toBe(hashOpaqueToken(oldRefreshToken));
    expect(unchanged?.tokenVersion).toBe(0);
  });

  test("changes password with bcrypt and rotates all prior access and refresh sessions", async () => {
    const response = await csrf(request(app).patch("/api/admin/profile/password").set("Authorization", `Bearer ${adminToken}`)).send({ currentPassword, newPassword: "New-admin-password-86", confirmPassword: "New-admin-password-86" });
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: admin.id, role: "ADMIN" });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.headers["set-cookie"]).toEqual(expect.arrayContaining([expect.stringContaining("eventsphere_refresh="), expect.stringContaining("eventsphere_csrf=")]));
    const updated = await UserModel.findById(admin.id).select("+passwordHash +refreshTokenHash");
    expect(updated?.passwordHash).not.toBe(initialPasswordHash);
    expect(await bcrypt.compare("New-admin-password-86", updated!.passwordHash)).toBe(true);
    expect(updated?.tokenVersion).toBe(1);
    expect(updated?.refreshTokenHash).not.toBe(hashOpaqueToken(oldRefreshToken));
    expect((await request(app).get("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`)).status).toBe(401);
    expect((await request(app).get("/api/admin/profile").set("Authorization", `Bearer ${response.body.accessToken}`)).status).toBe(200);
    const refresh = await request(app).post("/api/auth/refresh").set("Cookie", `${csrfCookie}; eventsphere_refresh=${oldRefreshToken}`).set("X-CSRF-Token", "admin-profile-csrf").set("Origin", "http://localhost:5173");
    expect(refresh.status).toBe(401);
  });

  test("rejects mismatched, weak, and bcrypt-overlong passwords", async () => {
    for (const body of [
      { currentPassword, newPassword: "short", confirmPassword: "short" },
      { currentPassword, newPassword: "Valid-admin-password-86", confirmPassword: "Different-admin-password-86" },
      { currentPassword, newPassword: "é".repeat(40), confirmPassword: "é".repeat(40) },
    ]) expect((await csrf(request(app).patch("/api/admin/profile/password").set("Authorization", `Bearer ${adminToken}`)).send(body)).status).toBe(400);
    expect((await UserModel.findById(admin.id).select("+passwordHash"))?.passwordHash).toBe(initialPasswordHash);
  });

  test("requires CSRF protection for profile and password mutations", async () => {
    expect((await request(app).patch("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`).set("Cookie", csrfCookie).send({ name: "No CSRF Header" })).status).toBe(403);
    expect((await request(app).patch("/api/admin/profile/password").set("Authorization", `Bearer ${adminToken}`).send({ currentPassword, newPassword: "New-admin-password-86", confirmPassword: "New-admin-password-86" })).status).toBe(403);
  });
});
