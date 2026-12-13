import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import { createAuthRoutes } from "./routes/authRoutes.ts";
import { createEventRoutes } from "./routes/eventRoutes.ts";
import { createAdminWorkflowRoutes } from "./routes/adminWorkflowRoutes.ts";
import { createOrganizerRoutes } from "./routes/organizerRoutes.ts";
import { createBookingRoutes } from "./routes/bookingRoutes.ts";
import { createCustomerRoutes } from "./routes/customerRoutes.ts";
import { authenticateToken } from "./middleware/authMiddleware.ts";
import { AuthService, type AuthServiceOptions } from "./services/authService.ts";
import { HttpError } from "./utils/httpError.ts";

export interface AppOptions extends AuthServiceOptions { authService?: AuthService; loginLimit?: number; }

const developmentOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
function configuredOrigin(value: string | undefined): string | undefined {
  if (!value || value.trim() === "*") return undefined;
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return undefined;
    return url.origin;
  } catch { return undefined; }
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const configuredOrigins = [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGINS ?? "").split(",")]
    .map(configuredOrigin)
    .filter((origin): origin is string => typeof origin === "string" && !developmentOrigins.includes(origin));
  const allowedOrigins = new Set([...developmentOrigins, ...configuredOrigins]);
  app.disable("x-powered-by");
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new HttpError(403, "Origin is not allowed"));
    },
  }));
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  const service = options.authService ?? new AuthService({
    deliverPasswordReset: options.deliverPasswordReset,
    canDeliverPasswordReset: options.canDeliverPasswordReset ?? (options.deliverPasswordReset ? true : undefined),
  });
  app.use("/api/auth", createAuthRoutes(service, options.loginLimit));
  app.use("/api/events", createEventRoutes());
  app.use("/api/admin", createAdminWorkflowRoutes(service));
  app.use("/api/organizer", createOrganizerRoutes());
  app.use("/api/bookings", createBookingRoutes());
  app.use("/api/customer", createCustomerRoutes(service));

  // The legacy event booking endpoint remains for its separate API phase.
  app.post("/api/events/:id/book", authenticateToken, (_req, res) => res.status(501).json({ error: "Booking persistence is not migrated yet" }));

  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ZodError) return res.status(400).json({ error: "Validation failed", details: error.issues.map(({ path, message }) => ({ path: path.join("."), message })) });
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const status = typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : 500;
    if (status >= 500) console.error(error);
    return res.status(status).json({ error: status >= 500 ? "Internal server error" : error instanceof Error ? error.message : "Request failed" });
  });
  return app;
}
