import mongoose, { Schema, Types, type Model } from "mongoose";
import { CheckInStatuses, type CheckInStatus } from "./types.ts";
export interface CheckIn { bookingId: Types.ObjectId; staffUserId?: Types.ObjectId; status: CheckInStatus; tokenHash?: string; tokenCiphertext?: string; tokenIv?: string; tokenAuthTag?: string; checkedAt?: Date; revokedAt?: Date; }
const schema = new Schema<CheckIn>({
  bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
  staffUserId: { type: Schema.Types.ObjectId, ref: "User" },
  status: { type: String, enum: CheckInStatuses, default: "VALID", required: true },
  tokenHash: { type: String, select: false },
  tokenCiphertext: { type: String, select: false },
  tokenIv: { type: String, select: false },
  tokenAuthTag: { type: String, select: false },
  checkedAt: Date,
  revokedAt: Date,
}, { timestamps: true });
schema.index({ staffUserId: 1, checkedAt: -1 });
schema.index({ tokenHash: 1 }, { unique: true, sparse: true });
export const CheckInModel: Model<CheckIn> = mongoose.models.CheckIn as Model<CheckIn> ?? mongoose.model<CheckIn>("CheckIn", schema);
