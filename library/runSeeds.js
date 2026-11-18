import connectToDatabase from "./mongodb.js";
import { seedCatalogue } from "./seedCatalogue.js";
import { seedAcademic } from "./seedAcademic.js";
import { seedSuperAdmin } from "./seedSuperAdmin.js";
import { seedFaqs } from "./seedFaqs.js";
import { User } from "../models/User.js";
import { Course } from "../models/Course.js";

await connectToDatabase();
await seedCatalogue();
await seedAcademic();
await seedSuperAdmin();
await seedFaqs();

const admins = await User.find({ role: "SUPER_ADMIN" }).select("email");
const courses = await Course.countDocuments();
console.log(`Super admins: ${admins.map((admin) => admin.email).join(", ") || "none"}`);
console.log(`Courses in database: ${courses}`);
process.exit(0);
