import { randomUUID, createHash } from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import type { Role } from "../models/roles.js";

export interface TokenPayload {
  userId: string;
  email: string;
  role: Role;
}
export interface RefreshPayload extends TokenPayload {
  jti: string;
}

type Ttl = NonNullable<SignOptions["expiresIn"]>;

export const ttlToMs = (ttl: string): number => {
  const m = /^(\d+)\s*(s|m|h|d)$/.exec(ttl);
  if (!m) throw new Error(`Unsupported TTL: ${ttl}`);
  const n = Number(m[1]);
  return n * { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as "s" | "m" | "h" | "d"];
};

export const issueAccessToken = (p: TokenPayload): string =>
  jwt.sign(p, env.JWT_ACCESS_SECRET, { expiresIn: env.JWT_ACCESS_TTL as Ttl, algorithm: "HS256" });

/** Returns the raw token plus the jti/hash/expiry the caller stores in RefreshToken. */
export function issueRefreshToken(p: TokenPayload) {
  const jti = randomUUID();
  const token = jwt.sign({ ...p, jti }, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_TTL as Ttl, algorithm: "HS256" });
  return {
    token,
    jti,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + ttlToMs(env.JWT_REFRESH_TTL)),
  };
}

export const verifyAccessToken = (token: string): TokenPayload =>
  jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ["HS256"] }) as TokenPayload;

export const verifyRefreshToken = (token: string): RefreshPayload =>
  jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ["HS256"] }) as RefreshPayload;

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export const buildTokenPayload = (user: { _id: { toString(): string }; email?: string }, role: Role): TokenPayload => ({
  userId: user._id.toString(),
  email: user.email ?? "",
  role,
});
