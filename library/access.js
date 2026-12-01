import { User } from "../models/User.js";
import { AuditLog } from "../models/AuditLog.js";

export const STAFF_PAGES = [
  { key: "students", label: "Students", roles: ["ADMIN", "SUPPORT"] },
  { key: "courses", label: "Courses", roles: ["ADMIN", "INSTRUCTOR"] },
  { key: "cohorts", label: "Cohorts", roles: ["ADMIN", "INSTRUCTOR"] },
  { key: "enrolments", label: "Manual enrolment", roles: ["ADMIN"] },
  { key: "grades", label: "Grades", roles: ["ADMIN", "INSTRUCTOR"] },
  { key: "assessments", label: "Assessments and exams", roles: ["ADMIN"] },
  { key: "attendance", label: "Attendance", roles: ["ADMIN", "INSTRUCTOR"] },
  { key: "support", label: "Support", roles: ["ADMIN", "SUPPORT"] },
  { key: "consultations", label: "Consultations", roles: ["ADMIN"] },
  { key: "contacts", label: "Contact messages", roles: ["ADMIN"] },
  { key: "schools", label: "Schools", roles: ["ADMIN"] },
  { key: "free-learning", label: "Free lessons", roles: ["ADMIN"] },
  { key: "events", label: "Events", roles: ["ADMIN"] },
  { key: "waitlist", label: "Waitlist", roles: ["ADMIN"] },
  { key: "event-waitlists", label: "Event waitlists", roles: ["ADMIN"] },
  { key: "bulk-email", label: "Bulk email", roles: ["ADMIN"] },
];

const OPTIONAL_PAGES = new Set(["consultations", "contacts"]);

export const CONTENT_PAGES = ["blog", "gallery", "faqs", "testimonials", "newsletter"];

export const SUPER_ONLY = ["payments", "audit", "staff"];

const assignable = new Set(STAFF_PAGES.map((page) => page.key));

export const sanitizePermissions = (role, permissions) => {
  if (role !== "ADMIN") return [];
  return [...new Set((permissions || []).map((item) => String(item)))].filter((key) =>
    assignable.has(key),
  );
};

export const allowedPages = (user) => {
  if (!user || user.isActive === false) return [];
  if (user.role === "SUPER_ADMIN") {
    return ["classes", ...STAFF_PAGES.map((page) => page.key), ...SUPER_ONLY, ...CONTENT_PAGES];
  }
  if (user.role === "CONTENT_MANAGER") return [...CONTENT_PAGES];
  if (user.role === "ADMIN") {
    const granted = user.permissions?.length
      ? user.permissions
      : STAFF_PAGES.filter((page) => page.roles.includes("ADMIN") && !OPTIONAL_PAGES.has(page.key)).map(
          (page) => page.key,
        );
    const pages = granted.filter((key) => assignable.has(key));
    if (!pages.includes("assessments")) pages.push("assessments");
    if (!pages.includes("schools")) pages.push("schools");
    if (!pages.includes("free-learning")) pages.push("free-learning");
    if (!pages.includes("events")) pages.push("events");
    if (!pages.includes("waitlist")) pages.push("waitlist");
    if (!pages.includes("event-waitlists")) pages.push("event-waitlists");
    if (!pages.includes("bulk-email")) pages.push("bulk-email");
    if (pages.includes("cohorts") && !pages.includes("classes")) pages.push("classes");
    return pages;
  }
  if (user.role === "INSTRUCTOR") return ["courses", "cohorts", "classes", "grades", "attendance"];
  if (user.role === "SUPPORT") return ["students", "support"];
  return [];
};

export const requirePage = (page) => async (req, res, next) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }
  if (!allowedPages(user).includes(page)) {
    return res.status(403).json({ error: true, message: "You do not have access to this area." });
  }
  req.staff = user;
  req.admin = user;
  return next();
};

export const requireContent = async (req, res, next) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }
  if (!["SUPER_ADMIN", "CONTENT_MANAGER"].includes(user.role)) {
    return res.status(403).json({ error: true, message: "Only the content manager can change website content." });
  }
  req.staff = user;
  return next();
};

export const writeAudit = async (req, action, entityType, entityId = "", metadata = {}) => {
  try {
    await AuditLog.create({
      actorId: req.staff?._id || req.user?.sub || null,
      action: String(action).slice(0, 80),
      entityType: String(entityType).slice(0, 60),
      entityId: String(entityId || "").slice(0, 80),
      ipAddress: String(req.ip || "").slice(0, 80),
      userAgent: String(req.get?.("user-agent") || "").slice(0, 250),
      metadata,
    });
  } catch (error) {
    console.error("Audit log failed:", error.message);
  }
};
