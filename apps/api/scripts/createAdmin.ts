/**
 * Creates (or promotes) the first admin account.
 *   npm run create-admin -- admin@example.com "Admin Name" [password]
 * Without a password a strong one is generated and printed once.
 */
import { randomBytes } from "node:crypto";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { hashPassword } from "../src/utils/password.js";

const [email, name = "Administrator", given] = process.argv.slice(2);
if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Usage: npm run create-admin -- <email> ["Name"] [password]');
  process.exit(1);
}
const password = given ?? randomBytes(12).toString("base64url");
if (password.length < 8) {
  console.error("Password must be at least 8 characters");
  process.exit(1);
}

await connectDB();
const existing = await User.findOne({ email: email.toLowerCase() });
if (existing) {
  existing.role = "admin";
  existing.password = await hashPassword(password);
  existing.accountStatus = "active";
  await existing.save();
  console.log(`Promoted existing user ${email} to admin and reset the password.`);
} else {
  await User.create({
    medicalName: "Meditrap Admin", ownerName: name, address: "N/A", email, contactNo: "0000000000",
    drugLicenseNo: `ADMIN-${randomBytes(4).toString("hex").toUpperCase()}`, drugLicenseImage: "n/a",
    password: await hashPassword(password), role: "admin", accountStatus: "active", isVerified: true,
  });
  console.log(`Created admin ${email}`);
}
if (!given) console.log(`Password (shown once): ${password}`);
await disconnectDB();
