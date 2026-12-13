import "dotenv/config";
process.env.JWT_SECRET ??= "phase2-test-secret-with-at-least-thirty-two-characters";
import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcrypt";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { UserModel } from "../src/models/User.ts";
import { hashPassword } from "../src/utils/password.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const enabled = Boolean(process.env.MONGODB_URI);
const prefix = `profile-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const csrfCookie = "eventsphere_csrf=profile-csrf-token";
let customer: InstanceType<typeof UserModel>;
let organizer: InstanceType<typeof UserModel>;
let customerToken: string;
let organizerToken: string;
let initialPasswordHash = "";
const csrf = (call: request.Test) => call.set("Cookie", csrfCookie).set("X-CSRF-Token", "profile-csrf-token").set("Origin", "http://localhost:5173");

(enabled ? describe : describe.skip)("MongoDB customer profile API", () => {
  beforeAll(async () => { await connectDatabase(); });
  beforeEach(async () => {
    initialPasswordHash = await hashPassword("Current-customer-password-42");
    customer = await UserModel.create({ email: `${prefix}${new mongoose.Types.ObjectId()}@example.test`, name: "Profile Customer", passwordHash: initialPasswordHash, role: "CUSTOMER" });
    organizer = await UserModel.create({ email: `${prefix}${new mongoose.Types.ObjectId()}@example.test`, name: "Profile Organizer", passwordHash: initialPasswordHash, role: "ORGANIZER" });
    customerToken = signAccessToken(customer); organizerToken = signAccessToken(organizer);
  });
  afterEach(async () => { await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) }); });
  afterAll(async () => { await disconnectDatabase(); });

  test("retrieves only safe customer profile fields", async () => {
    const response = await request(app).get("/api/customer/profile").set("Authorization", `Bearer ${customerToken}`);
    expect(response.status).toBe(200);
    expect(response.body.profile).toMatchObject({ id: customer.id, name: "Profile Customer", email: customer.email, role: "CUSTOMER", registeredAt: expect.any(String) });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|refreshToken|tokenVersion|isBlocked/);
  });

  test("updates the full name and preserves the customer role", async () => {
    const response = await csrf(request(app).patch("/api/customer/profile").set("Authorization", `Bearer ${customerToken}`)).send({ name: "Updated Customer Name" });
    expect(response.status).toBe(200);
    expect(response.body.profile).toMatchObject({ id: customer.id, name: "Updated Customer Name", email: customer.email, role: "CUSTOMER" });
    expect(await UserModel.findById(customer.id)).toMatchObject({ name: "Updated Customer Name", role: "CUSTOMER" });
  });

  test("rejects invalid name input and role escalation attempts", async () => {
    for (const body of [{ name: " " }, { name: "x" }, { name: "x".repeat(121) }, { name: "Role Hack", role: "ADMIN" }]) {
      expect((await csrf(request(app).patch("/api/customer/profile").set("Authorization", `Bearer ${customerToken}`)).send(body)).status).toBe(400);
    }
    expect((await UserModel.findById(customer.id))?.role).toBe("CUSTOMER");
    expect((await UserModel.findById(customer.id))?.name).toBe("Profile Customer");
  });

  test("requires authentication and the CUSTOMER role", async () => {
    expect((await request(app).get("/api/customer/profile")).status).toBe(401);
    expect((await request(app).patch("/api/customer/profile").set("Authorization", `Bearer ${organizerToken}`).send({ name: "Not Allowed" })).status).toBe(403);
    expect((await request(app).get("/api/customer/profile").set("Authorization", `Bearer ${organizerToken}`)).status).toBe(403);
  });

  test("changes the password with bcrypt and revokes previous access and refresh tokens", async () => {
    const response = await csrf(request(app).patch("/api/customer/profile/password").set("Authorization", `Bearer ${customerToken}`)).send({ currentPassword: "Current-customer-password-42", newPassword: "New-customer-password-86", confirmPassword: "New-customer-password-86" });
    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ id: customer.id, role: "CUSTOMER" });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.headers["set-cookie"]).toEqual(expect.arrayContaining([expect.stringContaining("eventsphere_refresh="), expect.stringContaining("eventsphere_csrf=")]));
    const updated = await UserModel.findById(customer.id).select("+passwordHash +refreshTokenHash");
    expect(updated?.passwordHash).not.toBe(initialPasswordHash);
    expect(await bcrypt.compare("New-customer-password-86", updated!.passwordHash)).toBe(true);
    expect(updated?.tokenVersion).toBe(customer.tokenVersion + 1);
    expect((await request(app).get("/api/customer/profile").set("Authorization", `Bearer ${customerToken}`)).status).toBe(401);
    expect((await request(app).get("/api/customer/profile").set("Authorization", `Bearer ${response.body.accessToken}`)).status).toBe(200);
  });

  test("rejects an incorrect current password without changing the account", async () => {
    const response = await csrf(request(app).patch("/api/customer/profile/password").set("Authorization", `Bearer ${customerToken}`)).send({ currentPassword: "wrong-password", newPassword: "New-customer-password-86", confirmPassword: "New-customer-password-86" });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Current password is incorrect");
    const unchanged = await UserModel.findById(customer.id).select("+passwordHash");
    expect(unchanged?.passwordHash).toBe(initialPasswordHash);
    expect(unchanged?.tokenVersion).toBe(customer.tokenVersion);
  });

  test("rejects a password confirmation mismatch before updating credentials", async () => {
    const response = await csrf(request(app).patch("/api/customer/profile/password").set("Authorization", `Bearer ${customerToken}`)).send({ currentPassword: "Current-customer-password-42", newPassword: "New-customer-password-86", confirmPassword: "Different-password-42" });
    expect(response.status).toBe(400);
    expect(response.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: "confirmPassword", message: "Passwords must match" })]));
    expect((await UserModel.findById(customer.id).select("+passwordHash"))?.passwordHash).toBe(initialPasswordHash);
  });

  test("requires CSRF validation when changing profile fields", async () => {
    const response = await request(app).patch("/api/customer/profile").set("Authorization", `Bearer ${customerToken}`).set("Cookie", csrfCookie).send({ name: "No CSRF Header" });
    expect(response.status).toBe(403);
    expect((await UserModel.findById(customer.id))?.name).toBe("Profile Customer");
  });
});
