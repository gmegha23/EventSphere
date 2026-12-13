import mongoose, { Schema, Types, type Model } from "mongoose";
export interface Review { userId: Types.ObjectId; eventId: Types.ObjectId; rating: number; comment?: string; }
const schema = new Schema<Review>({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true }, rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger }, comment: { type: String, maxlength: 5000 } }, { timestamps: true });
schema.index({ userId: 1, eventId: 1 }, { unique: true }); schema.index({ eventId: 1, createdAt: -1 });
export const ReviewModel: Model<Review> = mongoose.models.Review as Model<Review> ?? mongoose.model<Review>("Review", schema);