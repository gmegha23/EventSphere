import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("./authService", () => ({ api: { get: mocks.get } }));
import { eventError, eventService } from "./eventService";

describe("event API errors", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("uses public event list/search routes and combines name and category filters", async () => {
    mocks.get.mockResolvedValue({ data: { data: [], pagination: { page: 1, limit: 9, total: 0, pages: 0 } } });
    await eventService.list({ q: "Jazz", categoryId: "music", page: 1, limit: 9 });
    expect(mocks.get).toHaveBeenCalledWith("/events/search", { params: { q: "Jazz", categoryId: "music", page: 1, limit: 9 } });
    expect(mocks.get.mock.calls[0][1].params).not.toHaveProperty("admin");
  });

  it("preserves useful backend response messages", () => {
    expect(eventError({ response: { status: 503, data: { error: "MongoDB is unavailable" } } })).toBe("MongoDB is unavailable");
  });

  it("describes HTTP failures and unreachable API connections", () => {
    expect(eventError({ response: { status: 502, data: {} } })).toBe("The events API returned HTTP 502. Try again.");
    expect(eventError({ code: "ERR_NETWORK" })).toBe("Cannot reach the events API. Check the backend server and try again.");
  });
});
