import type { RequestHandler } from "express";
import { adminDashboardService } from "../services/adminDashboardService.ts";
import { adminDashboardQuerySchema } from "../validators/adminDashboardValidators.ts";

export const getAdminDashboardSummary: RequestHandler = async (req, res) => {
  const { from, to } = adminDashboardQuerySchema.parse(req.query);
  res.json({ data: await adminDashboardService.summary(from, to) });
};
