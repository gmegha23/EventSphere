import mongoose, { Schema, Types, type Model } from "mongoose";
import { SeatStatuses, type SeatStatus } from "./types.ts";
export interface Seat { eventId: Types.ObjectId; ticketTypeId: Types.ObjectId; label: string; status: SeatStatus; bookingId?: Types.ObjectId; holdExpiresAt?: Date; }
const schema = new Schema<Seat>({ eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true }, ticketTypeId: { type: Schema.Types.ObjectId, ref: "TicketType", required: true }, label: { type: String, required: true, trim: true, maxlength: 30 }, status: { type: String, enum: SeatStatuses, default: "AVAILABLE", required: true }, bookingId: { type: Schema.Types.ObjectId, ref: "Booking" }, holdExpiresAt: Date }, { timestamps: true });
schema.index({ eventId: 1, label: 1 }, { unique: true }); schema.index({ eventId: 1, status: 1, holdExpiresAt: 1 }); schema.index({ bookingId: 1 });
export const SeatModel: Model<Seat> = mongoose.models.Seat as Model<Seat> ?? mongoose.model<Seat>("Seat", schema);