import { Schema, model, type Types } from "mongoose";

/**
 * Who has read which announcement. One small row per (announcement, reader) instead of an ever-growing id list inside
 * the announcement itself (which every list request would have had to load).
 */
export interface IAnnouncementRead {
  _id: Types.ObjectId;
  announcementId: Types.ObjectId;
  userId: Types.ObjectId;
}

const schema = new Schema<IAnnouncementRead>({
  announcementId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
});
// Exclude malformed legacy rows from the constraint. Both fields are required by
// the schema, so every row written by this application is still unique per reader.
schema.index(
  { announcementId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      announcementId: { $type: "objectId" },
      userId: { $type: "objectId" },
    },
  },
);

export const AnnouncementRead = model<IAnnouncementRead>("AnnouncementRead", schema);
