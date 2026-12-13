import { Router } from "express";
import { cancelBooking, createBooking, getMyBooking, listMyBookings } from "../controllers/bookingController.ts";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireRole } from "../middleware/roleMiddleware.ts";
import { getMyTicket } from "../controllers/ticketController.ts";

export function createBookingRoutes() {
  const router = Router();
  router.get("/me", authenticateToken, requireRole("CUSTOMER"), listMyBookings);
  router.get("/:bookingId/ticket", authenticateToken, requireRole("CUSTOMER"), getMyTicket);
  router.post("/:bookingId/cancel", authenticateToken, requireRole("CUSTOMER"), cancelBooking);
  router.get("/:bookingId", authenticateToken, requireRole("CUSTOMER"), getMyBooking);
  router.post("/", authenticateToken, requireRole("CUSTOMER"), createBooking);
  return router;
}
