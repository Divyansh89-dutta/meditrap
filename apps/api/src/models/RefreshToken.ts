import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { ROLES, type Role } from "./roles.js";

/** Server-side record of every issued refresh token (hash only) so they can be rotated and revoked. */
export interface IRefreshToken {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  role: Role;
  /** JWT `jti`. */
  jti: string;
  /** sha256 of the raw token. */
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedBy?: string | null;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}
export type RefreshTokenDoc = HydratedDocument<IRefreshToken>;

const schema = new Schema<IRefreshToken>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ROLES, required: true },
    jti: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    // TTL: Mongo deletes the document once expiresAt passes.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    revokedAt: { type: Date, default: null },
    replacedBy: { type: String, default: null },
    ip: String,
    userAgent: String,
  },
  { timestamps: true },
);

export const RefreshToken = model<IRefreshToken>("RefreshToken", schema);
