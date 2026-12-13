import { test } from "node:test";
import assert from "node:assert/strict";
import { updateOrganizerProfileSchema } from "../src/validators/organizerProfileValidators.ts";

test("organizer profile accepts editable fields and rejects role escalation", () => {
  assert.deepEqual(updateOrganizerProfileSchema.parse({ name: "Sam Organizer", organizationName: "Sam Events", about: "Local event company", website: "https://example.test" }), {
    name: "Sam Organizer", organizationName: "Sam Events", about: "Local event company", website: "https://example.test",
  });
  assert.equal(updateOrganizerProfileSchema.safeParse({ role: "ADMIN" }).success, false);
  assert.equal(updateOrganizerProfileSchema.safeParse({ name: "x" }).success, false);
  assert.equal(updateOrganizerProfileSchema.safeParse({}).success, false);
});
