import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { HttpError } from "../utils/httpError.ts";

function equalTokens(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function allowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const allowed = (process.env.CORS_ORIGINS ?? process.env.FRONTEND_URL ?? "http://localhost:5173").split(",").map((value) => value.trim());
  return allowed.includes(origin);
}

export const requireCsrf: RequestHandler = (req, _res, next) => {
  const cookie = req.cookies?.eventsphere_csrf;
  const header = req.get("x-csrf-token");
  if (cookie && header) {
    if (!equalTokens(cookie, header)) return next(new HttpError(403, "CSRF validation failed"));
  } else if (!allowedOrigin(req.get("origin"))) {
    return next(new HttpError(403, "CSRF validation failed"));
  }
  next();
};
export const requireCsrfWhenRefreshCookiePresent: RequestHandler = (req, res, next) => {
  if (!req.cookies?.eventsphere_refresh) return next();
  return requireCsrf(req, res, next);
};