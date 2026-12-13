import { describe, expect, it } from "vitest";
import { authorizedReturnTo, eventBookingPath, eventDetailsPath, loginPathFor } from "./navigation";

describe("safe authentication return destinations", () => {
  it("builds the existing event details route and preserves it through login", () => {
    const eventPath = eventDetailsPath("event-123");
    expect(eventPath).toBe("/events/event-123");
    expect(loginPathFor(eventPath)).toBe("/login?returnTo=%2Fevents%2Fevent-123");
    expect(authorizedReturnTo(eventPath, "CUSTOMER")).toBe(eventPath);
  });

  it("rejects external, protocol-relative, and unauthorized role destinations", () => {
    expect(authorizedReturnTo("https://attacker.example", "CUSTOMER")).toBeNull();
    expect(authorizedReturnTo("//attacker.example/path", "CUSTOMER")).toBeNull();
    expect(authorizedReturnTo("/admin/dashboard", "CUSTOMER")).toBeNull();
    expect(authorizedReturnTo("/organizer/events/new", "CUSTOMER")).toBeNull();
  });

  it("keeps role-specific private destinations available only to the matching role", () => {
    expect(authorizedReturnTo("/customer/bookings", "CUSTOMER")).toBe("/customer/bookings");
    expect(authorizedReturnTo("/organizer/events/new", "ORGANIZER")).toBe("/organizer/events/new");
    expect(authorizedReturnTo("/organizer/bookings", "ORGANIZER")).toBe("/organizer/bookings");
    expect(authorizedReturnTo("/organizer/events/event-123/bookings", "ORGANIZER")).toBe("/organizer/events/event-123/bookings");
    expect(authorizedReturnTo("/admin/review", "ADMIN")).toBe("/admin/review");
    expect(authorizedReturnTo("/admin/bookings/booking-123", "ADMIN")).toBe("/admin/bookings/booking-123");
    expect(authorizedReturnTo("/admin/bookings/booking-123", "CUSTOMER")).toBeNull();
  });

  it("allows customer login to return to the booking route and blocks other roles", () => {
    const path = eventBookingPath("event-123");
    expect(path).toBe("/events/event-123/book");
    expect(authorizedReturnTo(path, "CUSTOMER")).toBe(path);
    expect(authorizedReturnTo(path, "ADMIN")).toBeNull();
    expect(authorizedReturnTo("https://evil.example/events/event-123/book", "CUSTOMER")).toBeNull();
    expect(authorizedReturnTo("/customer/bookings/booking-123", "CUSTOMER")).toBe("/customer/bookings/booking-123");
    expect(authorizedReturnTo("/customer/profile", "CUSTOMER")).toBe("/customer/profile");
    expect(authorizedReturnTo("/customer/bookings/booking-123", "ORGANIZER")).toBeNull();
    expect(authorizedReturnTo("/customer/profile", "ADMIN")).toBeNull();
  });
});
