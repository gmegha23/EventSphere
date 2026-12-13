import { Router, type RequestHandler } from "express";
import { createEventController } from "../controllers/eventController.ts";
import { authenticateToken } from "../middleware/authMiddleware.ts";
import { requireRole } from "../middleware/roleMiddleware.ts";

const adminRequired: RequestHandler[] = [authenticateToken, requireRole("ADMIN")];
const adminQuery: RequestHandler = (req, res, next) => {
  if (req.query.admin !== "true") return next();
  return authenticateToken(req, res, (authError) => {
    if (authError) return next(authError);
    return requireRole("ADMIN")(req, res, next);
  });
};

export function createEventRoutes() {
  const router = Router();
  const controller = createEventController();
  router.get("/categories", controller.categories);
  router.get("/search", adminQuery, (req, res, next) => req.query.admin === "true" ? controller.listAdmin(req, res, next) : controller.listPublic(req, res, next));
  router.get("/", adminQuery, (req, res, next) => req.query.admin === "true" ? controller.listAdmin(req, res, next) : controller.listPublic(req, res, next));
  router.post("/", ...adminRequired, controller.create);
  router.get("/:id", adminQuery, controller.get);
  router.put("/:id", ...adminRequired, controller.update);
  router.delete("/:id", ...adminRequired, controller.remove);
  router.post("/:id/add-seats", ...adminRequired, controller.addSeats);
  return router;
}
