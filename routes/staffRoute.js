import express from "express";
import bcryptjs from "bcryptjs";
import validator from "validator";
import verifyToken from "../middleware/verifyToken.js";
import { portalWriteLimiter } from "../middleware/portalWriteLimiter.js";
import { User } from "../models/User.js";
import { Order } from "../models/Order.js";
import { Cohort } from "../models/Cohort.js";
import { ClassSession } from "../models/ClassSession.js";
import { SupportTicket } from "../models/SupportTicket.js";
import { AuditLog } from "../models/AuditLog.js";
import { Enrollment } from "../models/Enrollment.js";
import { Course } from "../models/Course.js";
import { Contact } from "../models/Contact.js";
import Consultation from "../models/Consultation.js";
import { confirmConsultationPayment } from "./consultationRoute.js";
import { School } from "../models/School.js";
import { FreeLesson } from "../models/FreeLesson.js";
import { FreeLead } from "../models/FreeLead.js";
import { Waitlist } from "../models/Waitlist.js";
import { EventWaitlist } from "../models/EventWaitlist.js";
import { prepareOrder } from "../library/prepareOrder.js";
import { galleryUpload, uploadToCloudinary, deleteFromCloudinary } from "../resources/multer.js";
import { fulfillOrder } from "../library/fulfillOrder.js";
import { touch } from "../library/touchStamp.js";
import { generateTemporaryPassword } from "../utils/temporaryPassword.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";
import { staffInvite, supportReply, bulkMail } from "../config/emailTemplates.js";
import { COURSE_WAITLIST_KEY, eventListByKey, eventLists } from "../data/eventLists.js";
import {
  STAFF_PAGES,
  SUPER_ONLY,
  allowedPages,
  requirePage,
  sanitizePermissions,
  writeAudit,
} from "../library/access.js";

const router = express.Router();
router.use(verifyToken);
const clean = (value, max) => String(value || "").trim().slice(0, max);

const publicStaff = (user) => ({
  id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  role: user.role,
  permissions: user.permissions || [],
  isActive: user.isActive,
  pages: allowedPages(user),
});

router.get("/access", async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }
  const pages = allowedPages(user);
  if (!pages.length) {
    return res.status(403).json({ error: true, message: "This account does not have a staff area." });
  }
  return res.json({
    user: publicStaff(user),
    pages,
    assignable: STAFF_PAGES,
    superOnly: SUPER_ONLY,
  });
});

router.get("/overview", async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }
  const pages = allowedPages(user);
  if (!pages.length) {
    return res.status(403).json({ error: true, message: "This account does not have a staff area." });
  }

  const stats = {};
  if (pages.includes("students")) stats.students = await User.countDocuments({ role: "STUDENT" });
  if (pages.includes("courses")) stats.courses = await Course.countDocuments({ published: true });
  if (pages.includes("cohorts")) stats.cohorts = await Cohort.countDocuments({ status: "PUBLISHED" });
  if (pages.includes("payments")) {
    stats.pendingPayments = await Order.countDocuments({ status: { $in: ["PENDING", "AWAITING_PROOF"] } });
    stats.paidPayments = await Order.countDocuments({ status: "PAID" });
  }
  if (pages.includes("support")) {
    stats.openTickets = await SupportTicket.countDocuments({ status: { $in: ["OPEN", "REPLIED"] } });
  }
  if (pages.includes("consultations")) {
    stats.consultations = await Consultation.countDocuments({ paymentStatus: "paid", status: { $in: ["new", "contacted", "in-progress"] } });
  }
  if (pages.includes("contacts")) {
    stats.contacts = await Contact.countDocuments({ status: "unread" });
  }

  const recentPayments = pages.includes("payments")
    ? await Order.find().sort({ createdAt: -1 }).limit(5).select("firstName lastName email amount status reference createdAt")
    : [];
  const recentStudents = pages.includes("students")
    ? await User.find({ role: "STUDENT" }).sort({ createdAt: -1 }).limit(5).select("firstName lastName email studentId avatarUrl createdAt isActive")
    : [];
  const upcomingClasses = pages.includes("attendance")
    ? await ClassSession.find({ status: { $ne: "CANCELLED" }, endsAt: { $gte: new Date() } })
        .sort({ startsAt: 1 })
        .limit(4)
        .populate("courseId", "title")
        .populate("cohortId", "name")
    : [];
  if (pages.includes("attendance")) {
    stats.classes = await ClassSession.countDocuments({
      status: "SCHEDULED",
      endsAt: { $gte: new Date() },
    });
  }
  return res.json({
    role: user.role,
    stats,
    recentPayments,
    recentStudents,
    upcomingClasses: upcomingClasses.map((session) => ({
      id: session._id,
      title: session.title,
      course: session.courseId?.title,
      cohort: session.cohortId?.name,
      startsAt: session.startsAt,
      mode: session.mode,
    })),
    pages,
  });
});

router.get("/students", requirePage("students"), async (_req, res) => {
  const students = await User.find({ role: "STUDENT" })
    .sort({ createdAt: -1 })
    .limit(5000)
    .select("firstName lastName email studentId whatsapp location avatarUrl address city country occupation gender dateOfBirth isActive createdAt");
  return res.json({ students });
});

router.get("/students/:id", requirePage("students"), async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: "STUDENT" }).select(
    "firstName lastName email studentId whatsapp location avatarUrl address city country occupation gender dateOfBirth referralSource isActive createdAt profileCompleted",
  );
  if (!student) return res.status(404).json({ error: true, message: "Student not found." });
  const enrolments = await Enrollment.find({ userId: student._id })
    .populate("courseId", "title")
    .populate("cohortId", "name")
    .sort({ enrolledAt: -1 });
  return res.json({
    student,
    enrolments: enrolments.map((row) => ({
      id: row._id,
      course: row.courseId?.title || "Course",
      cohort: row.cohortId?.name || "Cohort",
      learningMode: row.learningMode,
      status: row.status,
      enrolledAt: row.enrolledAt,
    })),
  });
});

router.patch("/students/:id", requirePage("students"), portalWriteLimiter, async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: "STUDENT" });
  if (!student) return res.status(404).json({ error: true, message: "Student not found." });
  if (typeof req.body?.isActive === "boolean") student.isActive = req.body.isActive;
  if (req.staff.role === "SUPER_ADMIN") {
    const firstName = clean(req.body?.firstName, 80);
    const lastName = clean(req.body?.lastName, 80);
    const email = clean(req.body?.email, 254).toLowerCase();
    const whatsapp = clean(req.body?.whatsapp, 20);
    const location = clean(req.body?.location, 120);
    if (firstName) student.firstName = firstName;
    if (lastName) student.lastName = lastName;
    if (location) student.location = location;
    if (whatsapp) student.whatsapp = whatsapp;
    if (email && email !== student.email) {
      if (!validator.isEmail(email)) {
        return res.status(400).json({ error: true, message: "Enter a valid email address." });
      }
      const taken = await User.findOne({ email, _id: { $ne: student._id } });
      if (taken) {
        return res.status(409).json({ error: true, message: "Another account already uses that email." });
      }
      student.email = email;
    }
  }
  await student.save();
  await writeAudit(req, "STUDENT_UPDATED", "User", student._id);
  return res.json({ message: "Student updated.", student });
});

router.post("/enrolments", requirePage("enrolments"), portalWriteLimiter, async (req, res) => {
  try {
    const { order } = await prepareOrder(req.body, "manual");
    const result = await fulfillOrder(order.reference);
    await writeAudit(req, "MANUAL_ENROLMENT", "Order", order._id, { reference: order.reference });
    return res.status(201).json({
      message: result.accountCreated
        ? "Student created. The receipt and temporary password were sent by email."
        : "The course was added to the existing account and a receipt was sent.",
      emailSent: result.emailSent,
      reference: order.reference,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      error: true,
      message: status >= 500 ? "The enrolment could not be created." : error.message,
    });
  }
});

router.get("/payments", requirePage("payments"), async (_req, res) => {
  const payments = await Order.find({})
    .sort({ createdAt: -1 })
    .limit(5000)
    .select("reference email firstName lastName amount status gateway createdAt paidAt");
  return res.json({ payments });
});

router.get("/audit", requirePage("audit"), async (_req, res) => {
  const logs = await AuditLog.find({})
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("actorId", "firstName lastName email role");
  return res.json({
    logs: logs.map((log) => ({
      id: log._id,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      createdAt: log.createdAt,
      actor: log.actorId ? `${log.actorId.firstName} ${log.actorId.lastName}` : "System",
      role: log.actorId?.role || "",
    })),
  });
});

router.get("/staff", requirePage("staff"), async (_req, res) => {
  const staff = await User.find({ role: { $in: ["ADMIN", "INSTRUCTOR", "SUPPORT", "CONTENT_MANAGER", "SUPER_ADMIN"] } })
    .sort({ role: 1, firstName: 1 })
    .select("firstName lastName email role permissions isActive");
  return res.json({
    staff: staff.map(publicStaff),
    assignable: STAFF_PAGES,
  });
});

router.post("/staff", requirePage("staff"), portalWriteLimiter, async (req, res) => {
  const firstName = clean(req.body?.firstName, 80);
  const lastName = clean(req.body?.lastName, 80);
  const email = clean(req.body?.email, 254).toLowerCase();
  const role = clean(req.body?.role, 20).toUpperCase();
  if (!firstName || !lastName || !validator.isEmail(email)) {
    return res.status(400).json({ error: true, message: "Enter a name and a valid email." });
  }
  if (!["ADMIN", "INSTRUCTOR", "SUPPORT", "CONTENT_MANAGER"].includes(role)) {
    return res.status(400).json({ error: true, message: "Choose a staff role." });
  }
  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: true, message: "An account with this email already exists." });
  }
  const temporaryPassword = generateTemporaryPassword();
  const user = await User.create({
    firstName,
    lastName,
    email,
    passwordHash: await bcryptjs.hash(temporaryPassword, 12),
    role,
    permissions: sanitizePermissions(role, req.body?.permissions),
    mustChangePassword: true,
    profileCompleted: true,
    emailVerifiedAt: new Date(),
  });
  let emailSent = true;
  try {
    await sendTemplateEmail({
      to: email,
      subject: "Your ASCES staff account",
      template: staffInvite,
      variables: {
        FIRSTNAME: firstName,
        ROLE: role.toLowerCase().replaceAll("_", " "),
        TEMPORARY_PASSWORD: temporaryPassword,
      },
    });
  } catch (error) {
    emailSent = false;
    console.error("Staff invite email failed:", error.message);
  }
  await writeAudit(req, "STAFF_CREATED", "User", user._id, { role });
  return res.status(201).json({
    message: emailSent
      ? "Staff account created and the temporary password was emailed."
      : "Staff account created, but the email could not be sent.",
    user: publicStaff(user),
  });
});

router.patch("/staff/:id", requirePage("staff"), portalWriteLimiter, async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.role === "STUDENT" || user.role === "SUPER_ADMIN") {
    return res.status(404).json({ error: true, message: "That staff account cannot be changed here." });
  }
  if (Array.isArray(req.body?.permissions)) {
    user.permissions = sanitizePermissions(user.role, req.body.permissions);
  }
  if (typeof req.body?.isActive === "boolean") user.isActive = req.body.isActive;
  await user.save();
  await writeAudit(req, "STAFF_UPDATED", "User", user._id);
  return res.json({ message: "Staff access updated.", user: publicStaff(user) });
});

router.get("/cohorts", requirePage("cohorts"), async (_req, res) => {
  const cohorts = await Cohort.find({}).sort({ startsAt: 1 });
  return res.json({ cohorts });
});

router.patch("/cohorts/:id", requirePage("cohorts"), portalWriteLimiter, async (req, res) => {
  const cohort = await Cohort.findById(req.params.id);
  if (!cohort) return res.status(404).json({ error: true, message: "Cohort not found." });
  for (const field of ["registrationOpensAt", "registrationClosesAt", "startsAt", "endsAt"]) {
    if (req.body?.[field]) {
      const date = new Date(req.body[field]);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ error: true, message: "Enter a valid date." });
      }
      cohort[field] = date;
    }
  }
  if (req.body?.name) cohort.name = clean(req.body.name, 180);
  if (req.body?.intake) cohort.intake = clean(req.body.intake, 80);
  if (req.body?.school) cohort.school = clean(req.body.school, 180);
  if (req.body?.year) {
    const year = Number(req.body.year);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      return res.status(400).json({ error: true, message: "Enter a valid cohort year." });
    }
    cohort.year = year;
  }
  if (Array.isArray(req.body?.learningModes)) {
    const modes = req.body.learningModes.filter((mode) => ["ONLINE", "PHYSICAL"].includes(mode));
    if (!modes.length) {
      return res.status(400).json({ error: true, message: "Choose at least one learning mode." });
    }
    cohort.learningModes = modes;
  }
  if (["DRAFT", "PUBLISHED", "CANCELLED"].includes(req.body?.status)) cohort.status = req.body.status;
  await cohort.save();
  await touch("catalogue");
  await writeAudit(req, "COHORT_UPDATED", "Cohort", cohort._id);
  return res.json({ message: "Cohort updated.", cohort });
});

router.get("/support", requirePage("support"), async (_req, res) => {
  const tickets = await SupportTicket.find({})
    .sort({ createdAt: -1 })
    .limit(5000)
    .populate("userId", "firstName lastName email studentId");
  return res.json({ tickets });
});

router.post("/support/:id/reply", requirePage("support"), portalWriteLimiter, async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) return res.status(404).json({ error: true, message: "Ticket not found." });
  const body = clean(req.body?.body, 4000);
  if (body.length < 2) return res.status(400).json({ error: true, message: "Write a reply." });
  ticket.replies.push({ authorId: req.staff._id, body });
  ticket.status = "REPLIED";
  await ticket.save();
  const student = await User.findById(ticket.userId);
  if (student?.email) {
    try {
      await sendTemplateEmail({
        to: student.email,
        subject: `ASCES support: ${ticket.subject}`,
        template: supportReply,
        variables: { FIRSTNAME: student.firstName, BODY: body },
      });
    } catch (error) {
      console.error("Support reply email failed:", error.message);
    }
  }
  await writeAudit(req, "SUPPORT_REPLIED", "SupportTicket", ticket._id);
  return res.json({ message: "Reply sent." });
});

router.get("/attendance", requirePage("attendance"), async (_req, res) => {
  const now = new Date();
  const sessions = await ClassSession.find({
    status: { $ne: "CANCELLED" },
    startsAt: { $lte: new Date(now.getTime() + 15 * 60 * 1000) },
  })
    .sort({ endsAt: -1 })
    .limit(30)
    .populate("courseId", "title")
    .populate("cohortId", "name");
  return res.json({
    sessions: sessions.map((session) => ({
      id: session._id,
      title: session.title,
      course: session.courseId?.title,
      cohort: session.cohortId?.name,
      mode: session.mode,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      concluded: new Date(session.endsAt).getTime() <= now.getTime(),
      marked: session.attendance.length,
    })),
  });
});

router.get("/attendance/:sessionId/roster", requirePage("attendance"), async (req, res) => {
  const session = await ClassSession.findById(req.params.sessionId);
  if (!session) return res.status(404).json({ error: true, message: "Class session not found." });
  const query = clean(req.query?.q, 80).toLowerCase();
  const enrolments = await Enrollment.find({
    courseId: session.courseId,
    cohortId: session.cohortId,
    learningMode: session.mode,
    status: "ACTIVE",
  }).populate("userId", "firstName lastName email studentId avatarUrl whatsapp isActive");
  const students = enrolments
    .filter((row) => row.userId?.isActive !== false)
    .map((row) => {
      const marked = session.attendance.find((item) => String(item.userId) === String(row.userId._id));
      return {
        id: row.userId._id,
        firstName: row.userId.firstName,
        lastName: row.userId.lastName,
        email: row.userId.email,
        studentId: row.userId.studentId,
        avatarUrl: row.userId.avatarUrl || "",
        whatsapp: row.userId.whatsapp || "",
        status: marked?.status || "UNMARKED",
      };
    })
    .filter((student) => {
      if (!query) return true;
      const haystack = `${student.firstName} ${student.lastName} ${student.email} ${student.studentId}`.toLowerCase();
      return haystack.includes(query);
    });
  return res.json({ students });
});

router.post("/attendance/:sessionId", requirePage("attendance"), portalWriteLimiter, async (req, res) => {
  const session = await ClassSession.findById(req.params.sessionId);
  const ids = Array.isArray(req.body?.userIds) ? req.body.userIds.slice(0, 200) : [];
  if (!session || !ids.length) {
    return res.status(400).json({ error: true, message: "Select at least one student." });
  }
  const students = await User.find({ _id: { $in: ids }, role: "STUDENT", isActive: true });
  let marked = 0;
  for (const student of students) {
    const enrolled = await Enrollment.findOne({
      userId: student._id,
      courseId: session.courseId,
      cohortId: session.cohortId,
      learningMode: session.mode,
      status: "ACTIVE",
    });
    if (!enrolled) continue;
    const existing = session.attendance.find((row) => String(row.userId) === String(student._id));
    if (existing) existing.status = "PRESENT";
    else {
      session.attendance.push({
        userId: student._id,
        status: "PRESENT",
        markedBy: req.staff._id,
        note: "Marked by an instructor",
      });
    }
    marked += 1;
  }
  if (!marked) {
    return res.status(403).json({
      error: true,
      message: "Those students are not enrolled in this class mode.",
    });
  }
  await session.save();
  await writeAudit(req, "ATTENDANCE_MARKED", "ClassSession", session._id, { marked });
  return res.json({ message: `${marked} attendance record${marked === 1 ? "" : "s"} saved.` });
});

const readDate = (value, label) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`Enter a valid ${label}.`);
    error.statusCode = 400;
    throw error;
  }
  return date;
};

router.get("/cohorts/:id/sessions", requirePage("cohorts"), async (req, res) => {
  const cohort = await Cohort.findById(req.params.id);
  if (!cohort) return res.status(404).json({ error: true, message: "Cohort not found." });
  const [sessions, courses] = await Promise.all([
    ClassSession.find({ cohortId: cohort._id }).populate("courseId", "title").sort({ startsAt: 1 }),
    Course.find({ schoolSlug: cohort.schoolSlug, published: true }).select("title modules").sort({ title: 1 }),
  ]);
  return res.json({
    courses,
    sessions: sessions.map((session) => ({
      id: session._id,
      courseId: session.courseId?._id,
      course: session.courseId?.title,
      title: session.title,
      moduleId: session.moduleId || "",
      agenda: session.agenda || "",
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      mode: session.mode,
      joinUrl: session.joinUrl,
      location: session.location,
      status: session.status,
    })),
  });
});

router.post("/cohorts/:id/sessions", requirePage("cohorts"), portalWriteLimiter, async (req, res) => {
  try {
    const cohort = await Cohort.findById(req.params.id);
    const course = await Course.findById(req.body?.courseId);
    if (!cohort || !course || course.schoolSlug !== cohort.schoolSlug) {
      return res.status(400).json({ error: true, message: "Choose a course from this cohort's school." });
    }
    const startsAt = readDate(req.body?.startsAt, "start time");
    const endsAt = readDate(req.body?.endsAt, "end time");
    if (endsAt <= startsAt) {
      return res.status(400).json({ error: true, message: "The class must end after it starts." });
    }
    const mode = clean(req.body?.mode, 20).toUpperCase() === "PHYSICAL" ? "PHYSICAL" : "ONLINE";
    const session = await ClassSession.create({
      courseId: course._id,
      cohortId: cohort._id,
      title: clean(req.body?.title, 180) || `${course.title} class`,
      moduleId: req.body?.moduleId || null,
      agenda: clean(req.body?.agenda, 2000),
      startsAt,
      endsAt,
      mode,
      joinUrl: mode === "ONLINE" ? clean(req.body?.joinUrl, 500) : "",
      location: mode === "PHYSICAL" ? clean(req.body?.location, 180) : "",
      status: "SCHEDULED",
    });
    await writeAudit(req, "CLASS_CREATED", "ClassSession", session._id);
    return res.status(201).json({ message: "Class saved.", session });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The class could not be saved.",
    });
  }
});

router.patch("/sessions/:id", requirePage("cohorts"), portalWriteLimiter, async (req, res) => {
  try {
    const session = await ClassSession.findById(req.params.id);
    if (!session) return res.status(404).json({ error: true, message: "Class not found." });
    if (req.body?.title) session.title = clean(req.body.title, 180);
    if (req.body?.moduleId != null) session.moduleId = req.body.moduleId || null;
    if (req.body?.agenda != null) session.agenda = clean(req.body.agenda, 2000);
    if (req.body?.startsAt) session.startsAt = readDate(req.body.startsAt, "start time");
    if (req.body?.endsAt) session.endsAt = readDate(req.body.endsAt, "end time");
    if (session.endsAt <= session.startsAt) {
      return res.status(400).json({ error: true, message: "The class must end after it starts." });
    }
    if (req.body?.mode) session.mode = clean(req.body.mode, 20).toUpperCase() === "PHYSICAL" ? "PHYSICAL" : "ONLINE";
    if (req.body?.joinUrl != null) session.joinUrl = clean(req.body.joinUrl, 500);
    if (req.body?.location != null) session.location = clean(req.body.location, 180);
    if (["SCHEDULED", "COMPLETED", "CANCELLED"].includes(req.body?.status)) session.status = req.body.status;
    await session.save();
    await writeAudit(req, "CLASS_UPDATED", "ClassSession", session._id);
    return res.json({ message: "Class updated." });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The class could not be updated.",
    });
  }
});

router.get("/consultations", requirePage("consultations"), async (_req, res) => {
  const consultations = await Consultation.find({})
    .sort({ createdAt: -1 })
    .limit(5000)
    .select("-__v");
  return res.json({ consultations });
});

router.patch("/consultations/:id", requirePage("consultations"), portalWriteLimiter, async (req, res) => {
  const application = await Consultation.findById(req.params.id);
  if (!application) return res.status(404).json({ error: true, message: "Consultation was not found." });

  const statuses = ["awaiting-payment", "new", "contacted", "in-progress", "completed", "cancelled"];
  if (req.body?.status && statuses.includes(req.body.status)) {
    application.status = req.body.status;
  }

  if (req.body?.paymentStatus === "paid" && application.paymentStatus !== "paid") {
    await confirmConsultationPayment(application);
  } else {
    await application.save();
  }

  await writeAudit(req, "CONSULTATION_UPDATED", "Consultation", application._id, {
    status: application.status,
    paymentStatus: application.paymentStatus,
  });
  return res.json({ message: "Consultation updated.", consultation: application });
});

router.get("/waitlist", requirePage("waitlist"), async (_req, res) => {
  const entries = await Waitlist.find({}).sort({ createdAt: -1 }).limit(5000).select("-__v");
  return res.json({ entries });
});

router.get("/event-waitlists", requirePage("event-waitlists"), async (_req, res) => {
  const counts = await EventWaitlist.aggregate([
    { $group: { _id: "$listKey", total: { $sum: 1 } } },
  ]);
  const byKey = Object.fromEntries(counts.map((row) => [row._id, row.total]));
  const courseTotal = await Waitlist.countDocuments({});
  const lists = [
    {
      key: COURSE_WAITLIST_KEY,
      title: "Course intake waitlist",
      shortTitle: "Course intake",
      path: "/waitlist",
      total: courseTotal,
      kind: "course",
    },
    ...eventLists.map((event) => ({
      key: event.key,
      title: `${event.title}${event.edition ? ` — ${event.edition}` : ""}`,
      shortTitle: event.shortTitle,
      path: event.path,
      dateLabel: event.dateLabel,
      venue: event.venue,
      total: byKey[event.key] || 0,
      kind: "event",
    })),
  ];
  return res.json({ lists });
});

router.get("/event-waitlists/:listKey", requirePage("event-waitlists"), async (req, res) => {
  const listKey = clean(req.params.listKey, 80);
  if (listKey === COURSE_WAITLIST_KEY) {
    const entries = await Waitlist.find({})
      .sort({ createdAt: -1 })
      .limit(5000)
      .select("name email whatsapp callNumber country location source createdAt");
    return res.json({
      list: {
        key: COURSE_WAITLIST_KEY,
        title: "Course intake waitlist",
        shortTitle: "Course intake",
        kind: "course",
      },
      entries: entries.map((row) => ({
        _id: row._id,
        name: row.name,
        email: row.email,
        whatsapp: row.whatsapp,
        country: row.country || "",
        location: row.location,
        companyName: "",
        attendanceMode: "",
        source: row.source || "",
        createdAt: row.createdAt,
      })),
    });
  }

  const event = eventListByKey(listKey);
  if (!event) {
    return res.status(404).json({ error: true, message: "That waitlist was not found." });
  }
  const entries = await EventWaitlist.find({ listKey })
    .sort({ createdAt: -1 })
    .limit(5000)
    .select("-__v");
  return res.json({
    list: {
      key: event.key,
      title: `${event.title}${event.edition ? ` — ${event.edition}` : ""}`,
      shortTitle: event.shortTitle,
      kind: "event",
      attendanceChoice: event.attendanceChoice,
    },
    entries,
  });
});

router.post("/bulk-email", requirePage("bulk-email"), portalWriteLimiter, async (req, res) => {
  const listKey = clean(req.body?.listKey, 80);
  const subject = clean(req.body?.subject, 180);
  const heading = clean(req.body?.heading, 180) || subject;
  const body = clean(req.body?.body, 8000);
  const buttonUrl = clean(req.body?.buttonUrl, 500);
  const buttonLabel = clean(req.body?.buttonLabel, 80) || "Open link";
  const emails = [...new Set((req.body?.emails || []).map((item) => clean(item, 180).toLowerCase()).filter((item) => validator.isEmail(item)))].slice(0, 500);

  if (!subject || body.length < 2) {
    return res.status(400).json({ error: true, message: "Enter a subject and a message." });
  }
  if (!emails.length) {
    return res.status(400).json({ error: true, message: "Select at least one person." });
  }
  if (buttonUrl && !validator.isURL(buttonUrl, { require_protocol: true })) {
    return res.status(400).json({ error: true, message: "Enter a full link that starts with https:// or http://." });
  }

  let people = [];
  if (listKey === COURSE_WAITLIST_KEY) {
    people = await Waitlist.find({ email: { $in: emails } }).select("name email");
  } else {
    const event = eventListByKey(listKey);
    if (!event) {
      return res.status(404).json({ error: true, message: "That waitlist was not found." });
    }
    people = await EventWaitlist.find({ listKey, email: { $in: emails } }).select("name email");
  }

  if (!people.length) {
    return res.status(400).json({ error: true, message: "No matching people were found on that waitlist." });
  }

  const safeLabel = buttonLabel.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const safeUrl = buttonUrl.replace(/"/g, "&quot;");
  const buttonHtml = buttonUrl
    ? `<div style="text-align: center; margin-top: 8px"><a href="${safeUrl}" style="display: inline-block; padding: 8px 8px 8px 24px; background: #072616; border-radius: 12px; color: #ffffff; text-decoration: none; font-size: 14px; line-height: 36px; font-weight: bold">${safeLabel} <span style="display: inline-block; width: 36px; height: 36px; margin-left: 14px; background: #b7ff00; border-radius: 8px; text-align: center; font-size: 18px; line-height: 36px; color: #072616; vertical-align: middle">&#8599;</span></a></div>`
    : "";

  let sent = 0;
  const failed = [];
  for (const person of people) {
    try {
      await sendTemplateEmail({
        to: person.email,
        subject,
        template: bulkMail,
        variables: {
          NAME: person.name || "there",
          HEADING: heading,
          BODY: body,
          BUTTON_HTML: buttonHtml,
        },
      });
      sent += 1;
    } catch (error) {
      failed.push(person.email);
      console.error("Bulk email failed:", person.email, error.message);
    }
  }

  await writeAudit(req, "BULK_EMAIL_SENT", "Waitlist", null, {
    listKey,
    requested: emails.length,
    matched: people.length,
    sent,
    failed: failed.length,
    hasButton: Boolean(buttonUrl),
  });

  return res.json({
    message: `Email sent to ${sent} ${sent === 1 ? "person" : "people"}.`,
    sent,
    failed,
  });
});

router.get("/contacts", requirePage("contacts"), async (_req, res) => {
  const contacts = await Contact.find({}).sort({ createdAt: -1 }).limit(5000).select("-__v");
  return res.json({ contacts });
});

router.patch("/contacts/:id", requirePage("contacts"), portalWriteLimiter, async (req, res) => {
  const contact = await Contact.findById(req.params.id);
  if (!contact) return res.status(404).json({ error: true, message: "Message was not found." });
  const statuses = ["unread", "read", "replied", "archived"];
  if (!statuses.includes(req.body?.status)) {
    return res.status(400).json({ error: true, message: "Choose a valid message status." });
  }
  contact.status = req.body.status;
  if (req.body.status === "replied") {
    contact.repliedAt = new Date();
    contact.repliedBy = req.user.sub;
  }
  await contact.save();
  await writeAudit(req, "CONTACT_UPDATED", "Contact", contact._id, { status: contact.status });
  return res.json({ message: "Message updated.", contact });
});

router.get("/schools", requirePage("schools"), async (_req, res) => {
  const [schools, courses] = await Promise.all([
    School.find({}).sort({ sortOrder: 1, title: 1 }),
    Course.find({}).sort({ title: 1 }).select("title slug schoolSlug price onlinePrice physicalPrice"),
  ]);
  return res.json({ schools, courses });
});

router.patch("/schools/:id", requirePage("schools"), portalWriteLimiter, async (req, res) => {
  const school = await School.findById(req.params.id);
  if (!school) return res.status(404).json({ error: true, message: "School was not found." });
  const fields = ["title", "modeLabel", "introVideo", "startsAt", "serviceListLabel", "certificationTitle", "certificationText"];
  for (const field of fields) {
    if (req.body?.[field] != null) school[field] = clean(req.body[field], field === "certificationText" ? 500 : 180);
  }
  if (Array.isArray(req.body?.paragraphs)) {
    school.paragraphs = req.body.paragraphs.map((item) => clean(item, 2000)).filter(Boolean).slice(0, 8);
  }
  if (Array.isArray(req.body?.serviceList)) {
    school.serviceList = req.body.serviceList.map((item) => clean(item, 240)).filter(Boolean).slice(0, 12);
  }
  if (Array.isArray(req.body?.modes)) {
    school.modes = req.body.modes.filter((item) => ["ONLINE", "PHYSICAL"].includes(item));
  }
  await school.save();
  if (Array.isArray(req.body?.courseIds)) {
    await Course.updateMany(
      { _id: { $in: req.body.courseIds } },
      { $set: { schoolSlug: school.slug, school: school.title } },
    );
    await touch("catalogue");
  }
  await touch("school");
  await writeAudit(req, "SCHOOL_UPDATED", "School", school._id);
  return res.json({ message: "School saved.", school });
});

router.post("/schools/:id/video", requirePage("schools"), portalWriteLimiter, (req, res, next) => {
  galleryUpload.single("video")(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({ error: true, message: error.message || "The video could not be accepted." });
  });
}, async (req, res) => {
  const school = await School.findById(req.params.id);
  if (!school) return res.status(404).json({ error: true, message: "School was not found." });
  if (!req.file) return res.status(400).json({ error: true, message: "Choose a portrait video." });
  try {
    const uploaded = await uploadToCloudinary(req.file.buffer, "asces-schools", 2, { resourceType: "video" });
    if (school.portraitVideo?.publicId) await deleteFromCloudinary(school.portraitVideo.publicId, "video");
    school.portraitVideo = { url: uploaded.url, publicId: uploaded.public_id };
    await school.save();
    await touch("school");
    return res.json({ message: "School video saved.", school });
  } catch {
    return res.status(502).json({ error: true, message: "The video could not be stored." });
  }
});

router.get("/free-lessons", requirePage("free-learning"), async (_req, res) => {
  const lessons = await FreeLesson.find({}).sort({ sortOrder: 1, createdAt: -1 });
  const leads = await FreeLead.find({}).sort({ createdAt: -1 }).limit(5000);
  return res.json({ lessons, leads });
});

router.post("/free-lessons", requirePage("free-learning"), portalWriteLimiter, async (req, res) => {
  const title = clean(req.body?.title, 180);
  const youtubeUrl = clean(req.body?.youtubeUrl, 400);
  if (title.length < 2 || !youtubeUrl) {
    return res.status(400).json({ error: true, message: "Enter a title and a YouTube link." });
  }
  const lesson = await FreeLesson.create({
    title,
    youtubeUrl,
    description: clean(req.body?.description, 500),
    published: req.body?.published !== false,
    sortOrder: Number(req.body?.sortOrder) || 0,
  });
  await touch("lesson");
  return res.status(201).json({ message: "Lesson saved.", lesson });
});

router.patch("/free-lessons/:id", requirePage("free-learning"), portalWriteLimiter, async (req, res) => {
  const lesson = await FreeLesson.findById(req.params.id);
  if (!lesson) return res.status(404).json({ error: true, message: "Lesson was not found." });
  if (req.body?.title) lesson.title = clean(req.body.title, 180);
  if (req.body?.youtubeUrl) lesson.youtubeUrl = clean(req.body.youtubeUrl, 400);
  if (req.body?.description != null) lesson.description = clean(req.body.description, 500);
  if (req.body?.published != null) lesson.published = Boolean(req.body.published);
  await lesson.save();
  await touch("lesson");
  return res.json({ message: "Lesson updated.", lesson });
});

router.delete("/free-lessons/:id", requirePage("free-learning"), portalWriteLimiter, async (req, res) => {
  await FreeLesson.findByIdAndDelete(req.params.id);
  await touch("lesson");
  return res.json({ message: "Lesson removed." });
});

export default router;
