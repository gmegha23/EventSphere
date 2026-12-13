import request from "supertest";
import { jest } from "@jest/globals";
import { createApp } from "../src/app.ts";
import type { AuthService, AuthSession } from "../src/services/authService.ts";

const session: AuthSession = {
  user: { id: "user-1", name: "Test User", email: "test@example.com", role: "CUSTOMER" },
  accessToken: "test-access-token",
  refreshToken: "test-refresh-token",
  csrfToken: "test-csrf-token",
};
const service = {
  registerCustomer: jest.fn(async () => session),
  login: jest.fn(async () => session),
} as unknown as AuthService;
const oldOrigins = process.env.CORS_ORIGINS;
const oldFrontendUrl = process.env.FRONTEND_URL;
process.env.CORS_ORIGINS = "https://events.example.com";
process.env.FRONTEND_URL = "https://events.example.com";
const app = createApp({ authService: service });

describe("API CORS policy", () => {
  afterAll(() => {
    if (oldOrigins === undefined) delete process.env.CORS_ORIGINS; else process.env.CORS_ORIGINS = oldOrigins;
    if (oldFrontendUrl === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = oldFrontendUrl;
  });

  test.each(["http://localhost:5173", "http://127.0.0.1:5173", "https://events.example.com"])("allows configured origin %s", async (origin) => {
    const response = await request(app).options("/api/auth/login")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type");
    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  test("rejects unknown origins", async () => {
    const response = await request(app).options("/api/auth/login")
      .set("Origin", "https://attacker.example")
      .set("Access-Control-Request-Method", "POST");
    expect(response.status).toBe(403);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  test("registration and login requests from both development origins reach their Express handlers", async () => {
    for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"]) {
      const registration = await request(app).post("/api/auth/register").set("Origin", origin).send({
        name: "Test User", email: "test@example.com", password: "secure-password", confirmPassword: "secure-password",
      });
      expect(registration.status).toBe(201);
      expect(registration.headers["access-control-allow-origin"]).toBe(origin);
      expect(registration.headers["access-control-allow-credentials"]).toBe("true");

      const login = await request(app).post("/api/auth/login").set("Origin", origin).send({ email: "test@example.com", password: "secure-password" });
      expect(login.status).toBe(200);
      expect(login.headers["access-control-allow-origin"]).toBe(origin);
      expect(login.headers["access-control-allow-credentials"]).toBe("true");
    }
    expect(service.registerCustomer).toHaveBeenCalledTimes(2);
    expect(service.login).toHaveBeenCalledTimes(2);
  });
});
