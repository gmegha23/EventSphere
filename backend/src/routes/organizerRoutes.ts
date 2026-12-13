import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireCsrf } from "../middleware/csrfMiddleware.ts";
import { requireApprovedOrganizer, requireRole } from "../middleware/roleMiddleware.ts";
import { createEventSchema, updateEventSchema } from "../validators/eventValidators.ts";
import { updateOrganizerProfileSchema } from "../validators/organizerProfileValidators.ts";
import { workflowService } from "../services/workflowService.ts";
import { HttpError } from "../utils/httpError.ts";
import { organizerCheckInHistory, organizerTicketSummary, verifyOrganizerTicket } from "../controllers/ticketController.ts";

const approvedOrganizer: RequestHandler[] = [authenticateToken, requireRole("ORGANIZER"), requireApprovedOrganizer];
function principalId(req: Express.Request) { if (!req.authUser) throw new HttpError(401, "Authentication required"); return req.authUser.id; }
const organizerBookingQuery = z.object({
  q: z.string().trim().max(120).optional(),
  eventId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();
const checkInHistoryQuery = z.object({ q: z.string().trim().max(160).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict();

export function createOrganizerRoutes() {
  const router = Router();
  router.get("/profile", authenticateToken, requireRole("ORGANIZER"), async (req, res) => res.json({ data: await workflowService.organizerProfile(principalId(req)) }));
  router.patch("/profile", authenticateToken, requireRole("ORGANIZER"), requireCsrf, async (req, res) => res.json({ data: await workflowService.updateOrganizerProfile(principalId(req), updateOrganizerProfileSchema.parse(req.body)) }));
  router.get("/dashboard", ...approvedOrganizer, async (req, res) => res.json({ data: await workflowService.organizerDashboard(principalId(req)) }));
  router.get("/bookings", ...approvedOrganizer, async (req, res) => res.json(await workflowService.organizerBookings(principalId(req), organizerBookingQuery.parse(req.query))));
  router.get("/tickets/summary", ...approvedOrganizer, async (req, res) => res.json({ data: await organizerTicketSummary(principalId(req)) }));
  router.get("/tickets/check-ins", ...approvedOrganizer, async (req, res) => res.json(await organizerCheckInHistory(principalId(req), checkInHistoryQuery.parse(req.query))));
  router.post("/tickets/verify", ...approvedOrganizer, verifyOrganizerTicket);
  router.get("/events", ...approvedOrganizer, async (req, res) => res.json({ data: await workflowService.organizerEvents(principalId(req)) }));
  router.post("/events", ...approvedOrganizer, async (req, res) => res.status(201).json({ data: await workflowService.createOrganizerEvent(createEventSchema.parse(req.body), principalId(req)) }));
  router.get("/events/:id", authenticateToken, requireRole("ORGANIZER"), async (req, res) => res.json({ data: await workflowService.getOrganizerEvent(req.params.id, principalId(req)) }));
  router.put("/events/:id", ...approvedOrganizer, async (req, res) => res.json({ data: await workflowService.updateOrganizerEvent(req.params.id, updateEventSchema.parse(req.body), principalId(req)) }));
  router.delete("/events/:id", ...approvedOrganizer, async (req, res) => { await workflowService.deleteOrganizerEvent(req.params.id, principalId(req)); res.sendStatus(204); });
  router.post("/events/:id/submit", ...approvedOrganizer, async (req, res) => res.json({ data: await workflowService.submitEvent(req.params.id, principalId(req)) }));
  return router;
}
