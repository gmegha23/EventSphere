import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createAuthController } from "../controllers/authController.ts";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireCsrf, requireCsrfWhenRefreshCookiePresent } from "../middleware/csrfMiddleware.ts";
import type { AuthService } from "../services/authService.ts";

const defaultWindowMs = 15 * 60 * 1000;

function positiveInteger(value: string | number | undefined, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Login throttling is per client IP. Development gets a larger, bounded allowance;
 * production always keeps the established 10-attempt / 15-minute ceiling. */
export function resolveLoginRateLimitSettings(env: NodeJS.ProcessEnv = process.env, requestedLimit?: number) {
  const production = env.NODE_ENV === "production";
  const configuredLimit = positiveInteger(
    requestedLimit ?? (production ? env.LOGIN_RATE_LIMIT_MAX : env.LOGIN_RATE_LIMIT_DEV_MAX),
    production ? 10 : 100,
  );
  return {
    windowMs: production ? defaultWindowMs : positiveInteger(env.LOGIN_RATE_LIMIT_WINDOW_MS, defaultWindowMs),
    limit: Math.min(configuredLimit, production ? 10 : 1000),
  };
}

export function createAuthRoutes(service: AuthService, requestedLimit?: number) {
  const router = Router();
  const controller = createAuthController(service);
  const loginSettings = resolveLoginRateLimitSettings(process.env, requestedLimit);
  const loginLimiter = rateLimit({
    windowMs: loginSettings.windowMs,
    limit: loginSettings.limit,
    standardHeaders: true,
    legacyHeaders: false,
    // Count every request, including successful and failed logins, so attempts
    // continue to be monitored consistently.
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
    handler: (req, res) => {
      const resetTime = (req as typeof req & { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime;
      const retryAt = resetTime && Number.isFinite(resetTime.getTime()) ? resetTime : new Date(Date.now() + loginSettings.windowMs);
      const retryAfterSeconds = Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        error: "Too many login attempts. Please try again later.",
        retryAfterSeconds,
        retryAt: retryAt.toISOString(),
      });
    },
  });
  const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { error: "Too many password reset requests. Please try again later." } });
  router.post("/register", controller.register);
  router.post("/organizer/register", controller.registerOrganizer);
  router.post("/login", loginLimiter, controller.login);
  router.post("/refresh", requireCsrf, controller.refresh);
  router.post("/logout", requireCsrfWhenRefreshCookiePresent, controller.logout);
  router.get("/me", authenticateToken, controller.me);
  router.post("/forgot-password", resetLimiter, controller.forgotPassword);
  router.post("/reset-password", resetLimiter, controller.resetPassword);
  return router;
}
