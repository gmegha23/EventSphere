import mongoose, { Schema, Types, type Model } from "mongoose";
import { OrganizerStatuses, type OrganizerStatus } from "./types.ts";

export interface OrganizerProfile {
  userId: Types.ObjectId;
  displayName: string;
  bio?: string;
  website?: string;
  status: OrganizerStatus;
  approvedAt?: Date;
  rejectedAt?: Date;
  rejectionReason?: string;
  reviewedBy?: Types.ObjectId;
  organizationName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const schema = new Schema<OrganizerProfile>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  displayName: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  bio: { type: String, maxlength: 4000 },
  website: { type: String, trim: true },
  organizationName: { type: String, trim: true, minlength: 2, maxlength: 160 },
  status: { type: String, enum: OrganizerStatuses, default: "PENDING", required: true },
  approvedAt: Date,
  rejectedAt: Date,
  rejectionReason: { type: String, maxlength: 2000 },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });
schema.index({ displayName: 1 });
schema.index({ status: 1, createdAt: 1 });
schema.index({ createdAt: -1 });

export const OrganizerProfileModel: Model<OrganizerProfile> = mongoose.models.OrganizerProfile as Model<OrganizerProfile> ?? mongoose.model<OrganizerProfile>("OrganizerProfile", schema);
