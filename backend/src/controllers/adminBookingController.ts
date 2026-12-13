import type { RequestHandler } from "express";
import { adminBookingIdSchema, adminBookingListSchema } from "../validators/adminBookingValidators.ts";
import { adminBookingService } from "../services/adminBookingService.ts";

export const getAdminBookingSummary: RequestHandler = async (_req, res) => {
  res.json({ data: await adminBookingService.summary() });
};

export const listAdminBookings: RequestHandler = async (req, res) => {
  res.json(await adminBookingService.list(adminBookingListSchema.parse(req.query)));
};

export const getAdminBooking: RequestHandler = async (req, res) => {
  res.json({ data: await adminBookingService.details(adminBookingIdSchema.parse(req.params.id)) });
};
