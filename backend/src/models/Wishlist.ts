import mongoose, { Schema, Types, type Model } from "mongoose";
export interface Wishlist { userId: Types.ObjectId; eventId: Types.ObjectId; }
const schema = new Schema<Wishlist>({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true } }, { timestamps: true });
schema.index({ userId: 1, eventId: 1 }, { unique: true }); schema.index({ eventId: 1 });
export const WishlistModel: Model<Wishlist> = mongoose.models.Wishlist as Model<Wishlist> ?? mongoose.model<Wishlist>("Wishlist", schema);