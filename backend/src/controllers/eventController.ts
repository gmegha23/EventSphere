import type { RequestHandler } from "express";
import { EventService } from "../services/eventService.ts";
import { addSeatsSchema, createEventSchema, eventQuerySchema, updateEventSchema } from "../validators/eventValidators.ts";
import { HttpError } from "../utils/httpError.ts";

export function createEventController(service = new EventService()) {
  const list = (admin: boolean): RequestHandler => async (req, res) => {
    const query = eventQuerySchema.parse({ ...req.query, admin: admin ? "true" : "false" });
    res.json(await service.list(query, admin));
  };
  const categories: RequestHandler = async (_req, res) => { res.json({ data: await service.categories() }); };
  const get: RequestHandler = async (req, res) => { res.json({ data: await service.get(String(req.params.id), req.query.admin === "true") }); };
  const create: RequestHandler = async (req, res) => {
    if (!req.authUser) throw new HttpError(401, "Authentication required");
    res.status(201).json({ data: await service.create(createEventSchema.parse(req.body), req.authUser.id) });
  };
  const update: RequestHandler = async (req, res) => { res.json({ data: await service.update(String(req.params.id), updateEventSchema.parse(req.body)) }); };
  const remove: RequestHandler = async (req, res) => { await service.remove(String(req.params.id)); res.sendStatus(204); };
  const addSeats: RequestHandler = async (req, res) => {
    const { quantity } = addSeatsSchema.parse(req.body);
    res.json({ data: await service.addSeats(String(req.params.id), quantity) });
  };
  return {
    listPublic: list(false),
    listAdmin: list(true),
    categories, get, create, update, remove, addSeats,
  };
}
