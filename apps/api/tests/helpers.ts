import type { Express } from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { ensureIndexes } from "../src/config/db.js";
import * as M from "../src/models/index.js";
import { hashPassword } from "../src/utils/password.js";

export { M };
export const pw = "Passw0rd!x";
export const DAY = 86_400_000;
/** A byte sequence that passes the upload content sniffer (JPEG magic bytes). */
export const jpeg = Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCEATTJ/9k=", "base64"); // a real 8x8 JPEG (uploads are re-encoded with sharp, so fakes no longer pass)

let mongod: MongoMemoryServer | undefined;
export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await ensureIndexes(); // unique indexes act as locks; they must exist before the first test runs
}
export async function stopDb() {
  await mongoose.disconnect();
  await mongod?.stop();
}
export async function loadApp(): Promise<Express> {
  const { createApp } = await import("../src/app.js");
  return createApp();
}

/** `expect` with a readable label: failures print the check name and any extra context. */
export const check = (name: string, cond: unknown, extra?: unknown) => {
  if (!cond) throw new Error(`CHECK FAILED: ${name}${extra === undefined ? "" : ` :: ${JSON.stringify(extra)?.slice(0, 600)}`}`);
};

type Verb = "get" | "post" | "put" | "patch" | "delete";
export function client(app: Express) {
  return (method: Verb, path: string, token?: string, body?: object) => {
    let r = request(app)[method](`/api${path}`);
    if (token) r = r.set("Authorization", `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
}

let hashed: string | undefined;
const hash = async () => (hashed ??= await hashPassword(pw));
const now = () => new Date();
const trial = () => ({
  accountStatus: "active" as const, paymentStatus: "unpaid" as const, trialStartDate: now(),
  trialEndDate: new Date(Date.now() + 90 * DAY), isTrialActive: true,
});

export const mk = {
  owner: async (email: string, over: object = {}) =>
    M.User.create({ medicalName: `Pharma ${email}`, ownerName: "Owner", address: "12 Main street", email, contactNo: "9999999999", drugLicenseNo: `DL-${email}`, drugLicenseImage: "x/y.jpg", password: await hash(), ...trial(), ...over }),
  admin: (email: string) => mk.owner(email, { role: "admin" }),
  stockist: async (email: string, over: object = {}) =>
    M.Stockist.create({ name: `Stock ${email}`, email, phone: "9999999999", password: await hash(), status: "approved", approved: true, address: { city: "Pune" }, ...over }),
  purchaser: async (email: string, over: object = {}) =>
    M.Purchaser.create({ fullName: `Buyer ${email}`, email, address: "addr addr", contactNo: "9999999999", password: await hash(), aadharImage: "a/b.jpg", photo: "p/q.jpg", ...trial(), ...over }),
  expiredTrial: { trialStartDate: new Date(Date.now() - 100 * DAY), trialEndDate: new Date(Date.now() - 10 * DAY) },
};

export const login = async (app: Express, email: string, role = "medical_owner", password = pw) =>
  (await request(app).post("/api/auth/login").send({ email, password, role })).body as Record<string, any>;
export const token = async (app: Express, email: string, role = "medical_owner") => {
  const b = await login(app, email, role);
  if (!b.accessToken) throw new Error(`login failed for ${email}: ${JSON.stringify(b)}`);
  return b.accessToken as string;
};
