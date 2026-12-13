import type { Request, Response, NextFunction, RequestHandler } from "express";
import { UserModel } from "../models/User.ts";
import { verifyAccessToken } from "../utils/jwt.ts";
import { HttpError } from "../utils/httpError.ts";
import type { Role } from "../models/types.ts";

export interface AuthPrincipal { id: string; email: string; name: string; role: Role; tokenVersion: number; }
declare global { namespace Express { interface Request { authUser?: AuthPrincipal } } }

export const authenticateToken: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.get("authorization") ?? "");
  if (!match) return next(new HttpError(401, "Authentication required"));
  let claims;
  try { claims = verifyAccessToken(match[1]); }
  catch { return next(new HttpError(401, "Access token is invalid or expired")); }
  try {
    const user = await UserModel.findById(claims.sub);
    if (!user || user.isBlocked || user.tokenVersion !== claims.ver) return next(new HttpError(401, "Authentication is no longer valid"));
    req.authUser = { id: user._id.toString(), email: user.email, name: user.name, role: user.role, tokenVersion: user.tokenVersion };
    return next();
  } catch (error) { return next(error); }
};