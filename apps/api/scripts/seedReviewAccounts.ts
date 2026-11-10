/**
 * Creates (or resets) the demo accounts for store review: one pharmacy, stockist, purchaser and staff member, all
 * approved and with an active 12-month subscription so reviewers can reach every feature without paying.
 *
 *   REVIEW_PASSWORD='a-long-password' npm run seed:review -w apps/api -- yourdomain.com
 *
 * Emails become review.pharmacy@yourdomain.com etc. Safe to re-run (it recreates these four accounts only).
 * Run against PRODUCTION once, then paste the credentials into store/app-review-notes.md. Never commit the password.
 */
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Medicine } from "../src/models/Medicine.js";
import { Purchaser } from "../src/models/Purchaser.js";
import { Staff } from "../src/models/Staff.js";
import { Stockist } from "../src/models/Stockist.js";
import { User } from "../src/models/User.js";
import { hashPassword } from "../src/utils/password.js";

const domain = process.argv[2];
const pass = process.env.REVIEW_PASSWORD ?? "";
if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain) || pass.length < 12) {
  console.error("Usage: REVIEW_PASSWORD='<12+ chars>' npm run seed:review -w apps/api -- <your-domain.com>");
  process.exit(1);
}
const email = (r: string) => `review.${r}@${domain.toLowerCase()}`;

await connectDB();
const password = await hashPassword(pass);
const now = new Date();
const yearEnd = new Date(now.getTime() + 365 * 86_400_000);
const paid = { accountStatus: "active" as const, paymentStatus: "paid" as const, subscriptionPlan: "yearly" as const, subscriptionStartDate: now, subscriptionEndDate: yearEnd, planAmount: 120_000, paidAt: now, verifiedAt: now, isTrialActive: false, paymentRequired: false, approved: true };

await Promise.all([User.deleteMany({ email: email("pharmacy") }), Stockist.deleteMany({ email: email("stockist") }), Purchaser.deleteMany({ email: email("purchaser") }), Staff.deleteMany({ email: email("staff") })]);

const stockist = await Stockist.create({
  name: "Review Wholesale Co", contactPerson: "Reviewer", phone: "9000000001", email: email("stockist"), password,
  address: { street: "1 Review Road", city: "Pune", state: "Maharashtra", pincode: "411001" },
  medicines: ["Dolo 650", "Paracetamol 500"], status: "approved", approved: true, approvedAt: now,
});
await Medicine.updateOne(
  { name: "Dolo 650" },
  { $set: { genericName: "Paracetamol", active: true }, $addToSet: { stockists: stockist._id, stockistNames: stockist.name } },
  { upsert: true },
);
await User.create({
  medicalName: "Review Pharmacy", ownerName: "Reviewer", address: "2 Review Lane, Pune", email: email("pharmacy"), contactNo: "9000000002",
  drugLicenseNo: "REVIEW-PHARMACY-001", drugLicenseImage: "review/placeholder.jpg", password, role: "medical_owner", isVerified: true, ...paid,
});
await Purchaser.create({ fullName: "Review Purchaser", address: "3 Review Street, Pune", contactNo: "9000000003", email: email("purchaser"), password, aadharImage: "review/placeholder.jpg", photo: "review/placeholder.jpg", verified: true, ...paid });
await Staff.create({
  fullName: "Review Staff", contact: "9000000004", email: email("staff"), password, workForType: "stockist", workForId: stockist._id, workForName: stockist.name,
  stockist: stockist._id, approved: true, approvalStatus: "approved", approvedAt: now,
});

console.log("Review accounts ready (password = $REVIEW_PASSWORD):");
for (const r of ["pharmacy", "stockist", "purchaser", "staff"]) console.log(`  ${r.padEnd(10)} ${email(r)}`);
await disconnectDB();
