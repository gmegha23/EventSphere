import mongoose, { Schema, Types, type Model } from "mongoose";
export interface Notification { userId: Types.ObjectId; kind: string; title: string; body: string; readAt?: Date; }
const schema = new Schema<Notification>({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, kind: { type: String, required: true, trim: true, maxlength: 80 }, title: { type: String, required: true, trim: true, maxlength: 200 }, body: { type: String, required: true, maxlength: 5000 }, readAt: Date }, { timestamps: true });
schema.index({ userId: 1, readAt: 1, createdAt: -1 });
export const NotificationModel: Model<Notification> = mongoose.models.Notification as Model<Notification> ?? mongoose.model<Notification>("Notification", schema);