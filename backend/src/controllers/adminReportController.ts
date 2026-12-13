import type { RequestHandler } from "express";
import { adminEventReportQuerySchema, adminOrganizerReportQuerySchema, adminRevenueReportQuerySchema } from "../validators/adminReportValidators.ts";
import { adminReportService } from "../services/adminReportService.ts";

export const getAdminEventReport: RequestHandler = async (req, res) => {
  res.json(await adminReportService.events(adminEventReportQuerySchema.parse(req.query)));
};

export const getAdminOrganizerReport: RequestHandler = async (req, res) => {
  res.json(await adminReportService.organizers(adminOrganizerReportQuerySchema.parse(req.query)));
};

export const getAdminRevenueReport: RequestHandler = async (req, res) => {
  const { from, to } = adminRevenueReportQuerySchema.parse(req.query);
  res.json({ data: await adminReportService.revenue(from, to) });
};
