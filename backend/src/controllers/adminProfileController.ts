import type { RequestHandler } from "express";
import type { AuthService } from "../services/authService.ts";
import { sendSession } from "./authController.ts";
import { changePasswordSchema, updateProfileNameSchema } from "../validators/customerProfileValidators.ts";
import { HttpError } from "../utils/httpError.ts";

export function createAdminProfileController(service: AuthService) {
  return {
    get: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      res.json({ profile: await service.adminProfile(req.authUser.id) });
    }) as RequestHandler,
    update: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      const input = updateProfileNameSchema.parse(req.body);
      res.json({ profile: await service.updateAdminProfile(req.authUser.id, input.name) });
    }) as RequestHandler,
    changePassword: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      const input = changePasswordSchema.parse(req.body);
      const session = await service.changeAdminPassword(req.authUser.id, input);
      sendSession(res, session);
    }) as RequestHandler,
  };
}
