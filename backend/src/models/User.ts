import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";
import { Roles, type Role } from "./types.ts";

export interface User {
  email: string;
  passwordHash: string;
  name: string;
  role: Role;
  isBlocked: boolean;
  tokenVersion: number;
  refreshTokenHash?: string;
  refreshTokenExpiresAt?: Date;
  resetPasswordTokenHash?: string;
  resetPasswordExpiresAt?: Date;
  createdAt?: Date;
}
export type UserDocument = HydratedDocument<User>;

const schema = new Schema<User>({
  email: { type: String, required: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  role: { type: String, enum: Roles, default: "CUSTOMER", required: true },
  isBlocked: { type: Boolean, default: false, required: true },
  tokenVersion: { type: Number, default: 0, required: true, min: 0 },
  refreshTokenHash: { type: String, select: false },
  refreshTokenExpiresAt: { type: Date, select: false },
  resetPasswordTokenHash: { type: String, select: false },
  resetPasswordExpiresAt: { type: Date, select: false },
}, { timestamps: true });
schema.index({ email: 1 }, { unique: true });
schema.index({ role: 1, createdAt: -1 });
schema.index({ resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 }, { sparse: true });

export const UserModel: Model<User> = mongoose.models.User as Model<User> ?? mongoose.model<User>("User", schema);
