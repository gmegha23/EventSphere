import type { RequestHandler } from "express";
import { OrganizerProfileModel } from "../models/OrganizerProfile.ts";
import type { Role } from "../models/types.ts";
import { HttpError } from "../utils/httpError.ts";

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.authUser) return next(new HttpError(401, "Authentication required"));
    if (!roles.includes(req.authUser.role)) return next(new HttpError(403, "You do not have permission to access this resource"));
    next();
  };
}

export const requireApprovedOrganizer: RequestHandler = async (req, _res, next) => {
  if (!req.authUser || req.authUser.role !== "ORGANIZER") return next(new HttpError(403, "Organizer access is required"));
  try {
    const profile = await OrganizerProfileModel.findOne({ userId: req.authUser.id }).select("status");
    if (profile?.status !== "APPROVED") return next(new HttpError(403, "Organizer approval is required before publishing events"));
    return next();
  } catch (error) { return next(error); }
};