import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IAd {
  _id: Types.ObjectId;
  title: string;
  stockistId: Types.ObjectId;
  stockistName?: string;
  mediaType: "image" | "video";
  /** Cloudinary authenticated-asset ref; served via signed URL. */
  mediaUrl: string;
  isActive: boolean;
  expiresAt?: Date | null;
  clickCount: number;
  impressionCount: number;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
export type AdDoc = HydratedDocument<IAd>;

const adSchema = new Schema<IAd>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    stockistId: { type: Schema.Types.ObjectId, ref: "Stockist", required: true, index: true },
    stockistName: { type: String, trim: true },
    mediaType: { type: String, enum: ["image", "video"], required: true },
    mediaUrl: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
    clickCount: { type: Number, default: 0 },
    impressionCount: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

adSchema.index({ isActive: 1, expiresAt: 1 });

export const Ad = model<IAd>("Ad", adSchema);
