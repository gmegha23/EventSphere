import { Router } from "express";
import type { AuthService } from "../services/authService.ts";
import { createCustomerProfileController } from "../controllers/customerProfileController.ts";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireRole } from "../middleware/roleMiddleware.ts";
import { requireCsrf } from "../middleware/csrfMiddleware.ts";

export function createCustomerRoutes(service: AuthService) {
  const router = Router();
  const controller = createCustomerProfileController(service);
  const customer = [authenticateToken, requireRole("CUSTOMER")];
  router.get("/profile", ...customer, controller.get);
  router.patch("/profile", ...customer, requireCsrf, controller.update);
  router.patch("/profile/password", ...customer, requireCsrf, controller.changePassword);
  return router;
}
