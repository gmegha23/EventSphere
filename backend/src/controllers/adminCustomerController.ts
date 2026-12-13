import type { RequestHandler } from "express";
import { adminCustomerIdSchema, adminCustomerListSchema } from "../validators/adminCustomerValidators.ts";
import { adminCustomerService } from "../services/adminCustomerService.ts";
import { HttpError } from "../utils/httpError.ts";

const detailsQuerySchema = adminCustomerListSchema.pick({ page: true, limit: true });

export const listAdminCustomers: RequestHandler = async (req, res) => {
  res.json(await adminCustomerService.list(adminCustomerListSchema.parse(req.query)));
};

export const getAdminCustomer: RequestHandler = async (req, res) => {
  const customerId = adminCustomerIdSchema.parse(req.params.id);
  const { page, limit } = detailsQuerySchema.parse(req.query);
  res.json({ data: await adminCustomerService.details(customerId, page, limit) });
};

export function setAdminCustomerStatus(suspended: boolean): RequestHandler {
  return async (req, res) => {
    if (!req.authUser) throw new HttpError(401, "Authentication required");
    const customerId = adminCustomerIdSchema.parse(req.params.id);
    res.json({ data: await adminCustomerService.setSuspended(customerId, req.authUser.id, suspended) });
  };
}
