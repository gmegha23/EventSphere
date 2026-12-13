import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import type { User } from "../models/User.ts";

export interface AccessClaims extends JwtPayload { sub: string; ver: number; }
function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters");
  return value;
}

export function signAccessToken(user: Pick<User, "email" | "tokenVersion"> & { _id: { toString(): string } }): string {
  const options: SignOptions = { algorithm: "HS256", expiresIn: (process.env.JWT_ACCESS_TTL ?? "15m") as SignOptions["expiresIn"], issuer: "eventsphere-api", audience: "eventsphere-client" };
  return jwt.sign({ ver: user.tokenVersion }, secret(), { ...options, subject: user._id.toString() });
}

export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, secret(), { algorithms: ["HS256"], issuer: "eventsphere-api", audience: "eventsphere-client" });
  if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.ver !== "number") throw new jwt.JsonWebTokenError("Invalid access token claims");
  return payload as AccessClaims;
}
export function validateJwtConfig(): void { void secret(); }
