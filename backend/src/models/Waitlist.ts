import mongoose, { Schema, Types, type Model } from "mongoose";
export interface Waitlist { userId: Types.ObjectId; eventId: Types.ObjectId; status: "WAITING" | "NOTIFIED" | "FULFILLED"; notifiedAt?: Date; }
const schema = new Schema<Waitlist>({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true }, status: { type: String, enum: ["WAITING", "NOTIFIED", "FULFILLED"], default: "WAITING", required: true }, notifiedAt: Date }, { timestamps: true });
schema.index({ userId: 1, eventId: 1 }, { unique: true }); schema.index({ eventId: 1, status: 1, createdAt: 1 });
export const WaitlistModel: Model<Waitlist> = mongoose.models.Waitlist as Model<Waitlist> ?? mongoose.model<Waitlist>("Waitlist", schema);