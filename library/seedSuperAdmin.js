import bcryptjs from "bcryptjs";
import { User } from "../models/User.js";

export const seedSuperAdmin = async () => {
  const email = String(process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.SUPER_ADMIN_PASSWORD || "");
  if (!email || password.length < 12) {
    console.log(
      "Super admin seed skipped. Set SUPER_ADMIN_EMAIL and a SUPER_ADMIN_PASSWORD of at least 12 characters in SERVER/.env, then restart the API."
    );
    return;
  }

  const existing = await User.findOne({ email }).select("+passwordHash");
  if (existing) {
    if (existing.role !== "SUPER_ADMIN") {
      existing.role = "SUPER_ADMIN";
      await existing.save();
      console.log("Existing account promoted to super admin.");
    }
    return;
  }

  await User.create({
    firstName: "ASCES",
    lastName: "Super Admin",
    email,
    passwordHash: await bcryptjs.hash(password, 12),
    role: "SUPER_ADMIN",
    permissions: [],
    mustChangePassword: true,
    profileCompleted: true,
    emailVerifiedAt: new Date(),
  });
  console.log("Super admin account created from SUPER_ADMIN_EMAIL.");
};
