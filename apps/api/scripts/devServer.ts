/**
 * Zero-setup dev API: in-memory MongoDB seeded with one account per role, on :5077 (override with PORT).
 *   npm run dev:mem -w apps/api      then:  EXPO_PUBLIC_API_URL=http://localhost:5077 npm run web -w apps/mobile
 * All accounts use the password  Passw0rd!x  : owner@x.com (trial), exp@x.com (trial ended), pv@x.com (awaiting
 * verification), admin@x.com, stock@x.com (stockist), pur@x.com (purchaser). Never run this against real data.
 */
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
const mongod = await MongoMemoryServer.create();
Object.assign(process.env, {
  NODE_ENV: "development", MONGO_URI: mongod.getUri(), JWT_ACCESS_SECRET: "a".repeat(40), JWT_REFRESH_SECRET: "b".repeat(40),
  RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "secret", RAZORPAY_WEBHOOK_SECRET: "wh",
  // dummy Cloudinary credentials: enough to SIGN urls locally; uploads/deletes will fail (no network use here)
  CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "key", CLOUDINARY_API_SECRET: "secret",
});
await mongoose.connect(process.env.MONGO_URI!);
const M = await import("../src/models/index.js");
const { hashPassword } = await import("../src/utils/password.js");
const { createApp } = await import("../src/app.js");
const { initWebSocket } = await import("../src/services/wsManager.js");
const password = await hashPassword("Passw0rd!x");
const DAY = 864e5, now = new Date();
const trial = { accountStatus: "active", paymentStatus: "unpaid", trialStartDate: now, trialEndDate: new Date(Date.now() + 40 * DAY), isTrialActive: true };
const owner = (email: string, over = {}) => M.User.create({ medicalName: "City Pharmacy", ownerName: "Asha Sharma", address: "12 Main street", email, contactNo: "9999999999", drugLicenseNo: "DL-" + email, drugLicenseImage: "x/y.jpg", password, ...trial, ...over });
await owner("owner@x.com");
await owner("exp@x.com", { trialStartDate: new Date(Date.now() - 100 * DAY), trialEndDate: new Date(Date.now() - 10 * DAY) });
await owner("pv@x.com", { accountStatus: "pending_admin_verification", paymentStatus: "paid", subscriptionEndDate: new Date(Date.now() + 30 * DAY) });
await owner("admin@x.com", { role: "admin", medicalName: "Admin", ownerName: "Root" });
const stock = await M.Stockist.create({ name: "Wholesale Co", email: "stock@x.com", password, status: "approved", approved: true, phone: "9876543210", contactPerson: "Mehul Shah", address: { street: "4 Market Rd", city: "Pune", state: "MH" }, medicines: ["Paracetamol 500"] });
const stock2 = await M.Stockist.create({ name: "Apex Distributors", email: "apex@x.com", password, status: "approved", approved: true, address: { city: "Mumbai" } });
await M.Stockist.create({ name: "New Pharma Supplies", email: "newst@x.com", password, status: "processing", approved: false, address: { city: "Nashik" } });
const cipla = await M.Company.create({ name: "Cipla", stockists: [stock._id], stockistNames: [stock.name] });
await M.Medicine.create({ name: "Dolo 650", genericName: "Paracetamol", company: cipla._id, companyName: "Cipla", price: 30, stockists: [stock._id, stock2._id], stockistNames: [stock.name, stock2.name] });
await M.Medicine.create({ name: "Augmentin 625", genericName: "Amoxicillin", company: cipla._id, companyName: "Cipla", price: 220, stockists: [stock2._id], stockistNames: [stock2.name] });
const adminDoc = await M.User.findOne({ role: "admin" });
await M.Announcement.create({ title: "Welcome to Meditrap", message: "Order from verified stockists, request urgent items, and chat in real time.", targetRoles: ["medical_owner", "stockist", "purchaser", "staff"], createdBy: adminDoc!._id });
await M.Ad.create({ title: "Monsoon stock: antibiotics", stockistId: stock2._id, stockistName: stock2.name, mediaType: "image", mediaUrl: "meditrap/dev/ads/sample.jpg", createdBy: adminDoc!._id });
await M.Purchaser.create({ fullName: "Ravi Kumar", email: "pur@x.com", address: "addr addr", contactNo: "9999999999", password, aadharImage: "a/b.jpg", photo: "p/q.jpg", ...trial });
const port = Number(process.env.PORT ?? 5077);
initWebSocket(createApp().listen(port, () => console.log(`Meditrap dev API (in-memory DB) ready on http://localhost:${port}`)));
