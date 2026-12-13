import mongoose, { Schema, type Model } from "mongoose";
export interface EventCategory { name: string; slug: string; description?: string; active: boolean; }
const schema = new Schema<EventCategory>({ name: { type: String, required: true, trim: true, maxlength: 100 }, slug: { type: String, required: true, trim: true, lowercase: true }, description: { type: String, maxlength: 1000 }, active: { type: Boolean, default: true } }, { timestamps: true });
schema.index({ name: 1 }, { unique: true }); schema.index({ slug: 1 }, { unique: true });
export const EventCategoryModel: Model<EventCategory> = mongoose.models.EventCategory as Model<EventCategory> ?? mongoose.model<EventCategory>("EventCategory", schema);