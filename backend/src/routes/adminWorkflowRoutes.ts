import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireRole } from "../middleware/roleMiddleware.ts";
import { workflowService } from "../services/workflowService.ts";
import { HttpError } from "../utils/httpError.ts";
import { getAdminCustomer, listAdminCustomers, setAdminCustomerStatus } from "../controllers/adminCustomerController.ts";
import { getAdminBooking, getAdminBookingSummary, listAdminBookings } from "../controllers/adminBookingController.ts";
import { getAdminDashboardSummary } from "../controllers/adminDashboardController.ts";
import { getAdminEventReport, getAdminOrganizerReport, getAdminRevenueReport } from "../controllers/adminReportController.ts";
import { createAdminProfileController } from "../controllers/adminProfileController.ts";
import type { AuthService } from "../services/authService.ts";
import { requireCsrf } from "../middleware/csrfMiddleware.ts";

const admin: RequestHandler[] = [authenticateToken, requireRole("ADMIN")];
const idSchema = z.string().regex(/^[a-f\d]{24}$/i);
const rejectSchema = z.object({ reason: z.string().trim().min(1).max(2000) }).strict();
const paginationSchema = z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(), q: z.string().trim().max(160).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict();

export function createAdminWorkflowRoutes(authService: AuthService) {
  const router = Router();
  const profile = createAdminProfileController(authService);
  router.get("/organizers", ...admin, async (req, res) => res.json(await workflowService.organizers(paginationSchema.parse(req.query))));
  router.get("/organizers/:id", ...admin, async (req, res) => res.json({ data: await workflowService.organizer(idSchema.parse(req.params.id)) }));
  router.patch("/organizers/:id/approve", ...admin, async (req, res) => { if (!req.authUser) throw new HttpError(401, "Authentication required"); res.json({ data: await workflowService.reviewOrganizer(idSchema.parse(req.params.id), req.authUser.id, "APPROVED") }); });
  router.patch("/organizers/:id/reject", ...admin, async (req, res) => { if (!req.authUser) throw new HttpError(401, "Authentication required"); const { reason } = rejectSchema.parse(req.body); res.json({ data: await workflowService.reviewOrganizer(idSchema.parse(req.params.id), req.authUser.id, "REJECTED", reason) }); });
  router.get("/events/review", ...admin, async (req, res) => res.json({ data: await workflowService.pendingEvents(typeof req.query.status === "string" ? req.query.status : undefined) }));
  router.patch("/events/:id/approve", ...admin, async (req, res) => { if (!req.authUser) throw new HttpError(401, "Authentication required"); res.json({ data: await workflowService.reviewEvent(idSchema.parse(req.params.id), req.authUser.id, "APPROVED") }); });
  router.patch("/events/:id/reject", ...admin, async (req, res) => { if (!req.authUser) throw new HttpError(401, "Authentication required"); const { reason } = rejectSchema.parse(req.body); res.json({ data: await workflowService.reviewEvent(idSchema.parse(req.params.id), req.authUser.id, "REJECTED", reason) }); });
  router.patch("/events/:id/publish", ...admin, async (req, res) => res.json({ data: await workflowService.publishEvent(idSchema.parse(req.params.id), true) }));
  router.patch("/events/:id/unpublish", ...admin, async (req, res) => res.json({ data: await workflowService.publishEvent(idSchema.parse(req.params.id), false) }));
  router.get("/customers", ...admin, listAdminCustomers);
  router.get("/customers/:id", ...admin, getAdminCustomer);
  router.post("/customers/:id/suspend", ...admin, setAdminCustomerStatus(true));
  router.post("/customers/:id/reactivate", ...admin, setAdminCustomerStatus(false));
  router.get("/bookings/summary", ...admin, getAdminBookingSummary);
  router.get("/bookings", ...admin, listAdminBookings);
  router.get("/bookings/:id", ...admin, getAdminBooking);
  router.get("/dashboard/summary", ...admin, getAdminDashboardSummary);
  router.get("/profile", ...admin, profile.get);
  router.patch("/profile", ...admin, requireCsrf, profile.update);
  router.patch("/profile/password", ...admin, requireCsrf, profile.changePassword);
  router.get("/reports/events", ...admin, getAdminEventReport);
  router.get("/reports/organizers", ...admin, getAdminOrganizerReport);
  router.get("/reports/revenue", ...admin, getAdminRevenueReport);
  return router;
}
