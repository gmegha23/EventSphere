import "dotenv/config";
process.env.JWT_SECRET ??= "phase2-test-secret-with-at-least-thirty-two-characters";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { OrganizerProfileModel } from "../src/models/OrganizerProfile.ts";
import { UserModel } from "../src/models/User.ts";
import { signAccessToken } from "../src/utils/jwt.ts";

const enabled = Boolean(process.env.MONGODB_URI);
const prefix = `orgprof-${new mongoose.Types.ObjectId()}-`;
const app = createApp();
const csrfCookie = "eventsphere_csrf=organizer-profile-csrf";
const csrf = (call: request.Test) => call.set("Cookie", csrfCookie).set("X-CSRF-Token", "organizer-profile-csrf").set("Origin", "http://localhost:5173");

(enabled ? describe : describe.skip)("Organizer profile API", () => {
  let organizer: InstanceType<typeof UserModel>;
  let customer: InstanceType<typeof UserModel>;
  let organizerToken: string;
  let customerToken: string;
  beforeAll(async () => { await connectDatabase(); });
  beforeEach(async () => {
    [organizer, customer] = await UserModel.create([
      { name: "Organizer Profile User", email: `${prefix}host@example.test`, passwordHash: "test-only-hash", role: "ORGANIZER" },
      { name: "Customer Profile User", email: `${prefix}customer@example.test`, passwordHash: "test-only-hash", role: "CUSTOMER" },
    ]);
    organizerToken = signAccessToken(organizer); customerToken = signAccessToken(customer);
    await OrganizerProfileModel.create({ userId: organizer._id, displayName: "Profile Org", organizationName: "Profile Org", bio: "Events", website: "https://old.example.test", status: "APPROVED" });
  });
  afterEach(async () => {
    await OrganizerProfileModel.deleteMany({ userId: organizer?._id });
    await UserModel.deleteMany({ email: new RegExp(`^${prefix}`) });
  });
  afterAll(async () => { await disconnectDatabase(); });

  test("returns safe organizer fields and updates only editable profile values", async () => {
    const read = await request(app).get("/api/organizer/profile").set("Authorization", `Bearer ${organizerToken}`);
    expect(read.status).toBe(200);
    expect(read.body.data).toMatchObject({ name: organizer.name, email: organizer.email, organizationName: "Profile Org", status: "APPROVED" });
    expect(JSON.stringify(read.body)).not.toMatch(/passwordHash|refreshToken|tokenVersion/);

    const updated = await csrf(request(app).patch("/api/organizer/profile").set("Authorization", `Bearer ${organizerToken}`)).send({ name: "Organizer Updated", organizationName: "Updated Events", about: "Updated about", website: "https://updated.example.test" });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ name: "Organizer Updated", organizationName: "Updated Events", about: "Updated about", website: "https://updated.example.test", status: "APPROVED" });
    expect(await UserModel.findById(organizer.id)).toMatchObject({ name: "Organizer Updated", role: "ORGANIZER" });
  });

  test("rejects role escalation, invalid updates, missing CSRF, and non-organizer access", async () => {
    for (const body of [{ role: "ADMIN" }, { name: "x" }, { organizationName: " " }]) {
      expect((await csrf(request(app).patch("/api/organizer/profile").set("Authorization", `Bearer ${organizerToken}`)).send(body)).status).toBe(400);
    }
    expect((await request(app).patch("/api/organizer/profile").set("Authorization", `Bearer ${organizerToken}`).set("Cookie", csrfCookie).send({ name: "Missing CSRF" })).status).toBe(403);
    expect((await request(app).get("/api/organizer/profile")).status).toBe(401);
    expect((await request(app).get("/api/organizer/profile").set("Authorization", `Bearer ${customerToken}`)).status).toBe(403);
    expect((await UserModel.findById(organizer.id))?.role).toBe("ORGANIZER");
  });
});
