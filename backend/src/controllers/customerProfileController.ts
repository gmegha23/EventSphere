import type { RequestHandler } from "express";
import type { AuthService } from "../services/authService.ts";
import { sendSession } from "./authController.ts";
import { updateCustomerProfileSchema, changeCustomerPasswordSchema } from "../validators/customerProfileValidators.ts";
import { HttpError } from "../utils/httpError.ts";

export function createCustomerProfileController(service: AuthService) {
  return {
    get: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      res.json({ profile: await service.customerProfile(req.authUser.id) });
    }) as RequestHandler,
    update: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      const input = updateCustomerProfileSchema.parse(req.body);
      res.json({ profile: await service.updateCustomerProfile(req.authUser.id, input.name) });
    }) as RequestHandler,
    changePassword: (async (req, res) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      const input = changeCustomerPasswordSchema.parse(req.body);
      const session = await service.changeCustomerPassword(req.authUser.id, input);
      sendSession(res, session);
    }) as RequestHandler,
  };
}
