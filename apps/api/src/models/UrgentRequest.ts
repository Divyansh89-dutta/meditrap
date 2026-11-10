import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const URGENT_STATUS = ["pending", "accepted", "completed", "cancelled"] as const;

export interface IUrgentRequest {
  _id: Types.ObjectId;
  createdBy: Types.ObjectId;
  createdByName?: string;
  items: { name: string; quantity: number; description?: string | null }[];
  urgencyNote?: string | null;
  status: (typeof URGENT_STATUS)[number];
  acceptedBy?: Types.ObjectId | null;
  acceptedByName?: string | null;
  acceptedAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export type UrgentRequestDoc = HydratedDocument<IUrgentRequest>;

const urgentRequestSchema = new Schema<IUrgentRequest>(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, trim: true },
    items: {
      type: [
        new Schema(
          {
            name: { type: String, required: true, trim: true, maxlength: 200 },
            quantity: { type: Number, required: true, default: 1, min: 1 },
            description: { type: String, trim: true, maxlength: 500, default: null },
          },
          { _id: false },
        ),
      ],
      validate: [(v: unknown[]) => v.length > 0, "At least one item is required"],
    },
    urgencyNote: { type: String, trim: true, maxlength: 500, default: null },
    status: { type: String, enum: URGENT_STATUS, default: "pending" },
    acceptedBy: { type: Schema.Types.ObjectId, ref: "Purchaser", default: null },
    acceptedByName: { type: String, default: null },
    acceptedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

urgentRequestSchema.index({ createdBy: 1, createdAt: -1 });
urgentRequestSchema.index({ status: 1, createdAt: -1 });
urgentRequestSchema.index({ acceptedBy: 1, status: 1 });

export const UrgentRequest = model<IUrgentRequest>("UrgentRequest", urgentRequestSchema);
