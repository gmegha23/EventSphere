import mongoose, { Schema, Types, type Model } from "mongoose";
import { RefundStatuses, type RefundStatus } from "./types.ts";
export interface Refund { bookingId: Types.ObjectId; amountMinor: number; status: RefundStatus; providerRefundId?: string; reason?: string; }
const schema = new Schema<Refund>({ bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true }, amountMinor: { type: Number, required: true, min: 1, validate: Number.isInteger }, status: { type: String, enum: RefundStatuses, default: "PENDING", required: true }, providerRefundId: String, reason: { type: String, maxlength: 2000 } }, { timestamps: true });
schema.index({ providerRefundId: 1 }, { unique: true, sparse: true }); schema.index({ bookingId: 1, status: 1 });
export const RefundModel: Model<Refund> = mongoose.models.Refund as Model<Refund> ?? mongoose.model<Refund>("Refund", schema);