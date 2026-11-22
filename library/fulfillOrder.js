import bcryptjs from "bcryptjs";
import { User } from "../models/User.js";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { Enrollment } from "../models/Enrollment.js";
import { Order } from "../models/Order.js";
import { generateTemporaryPassword } from "../utils/temporaryPassword.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[character];
  });

const naira = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);

const nextStudentId = async () => {
  const year = new Date().getFullYear();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const count = await User.countDocuments({ role: "STUDENT" });
    const studentId = `ASCES-${year}-${String(count + 1 + attempt).padStart(4, "0")}`;
    const taken = await User.exists({ studentId });
    if (!taken) return studentId;
  }

  return `ASCES-${year}-${Date.now().toString().slice(-6)}`;
};

const receiptHtml = ({
  firstName,
  title,
  amount,
  cohortName,
  learningMode,
  reference,
  temporaryPassword,
  studentId,
}) => `<div style="font-family:Arial,sans-serif;color:#1e293b;line-height:1.5">
  <p>Hello ${escapeHtml(firstName)},</p>
  <p>Your payment for <strong>${escapeHtml(title)}</strong> has been received.</p>
  <p>Amount: ${escapeHtml(naira(amount))}<br/>
  Cohort: ${escapeHtml(cohortName)}<br/>
  Learning mode: ${escapeHtml(learningMode)}<br/>
  Receipt reference: ${escapeHtml(reference)}<br/>
  Student ID: ${escapeHtml(studentId)}</p>
  ${
    temporaryPassword
      ? `<p>An ASCES student account has been created for this email. Your temporary password is:</p>
         <p style="font-size:18px"><strong>${escapeHtml(temporaryPassword)}</strong></p>
         <p>Sign in and change this password before you continue. You will also be asked to complete your profile.</p>`
      : `<p>This course has been added to your existing ASCES account. Sign in with your current password.</p>`
  }
  <p>Training the People. Transforming the Industry. Protecting the Planet.</p>
</div>`;

export const fulfillOrder = async (reference) => {
  const order = await Order.findOne({ reference });
  if (!order) {
    const error = new Error("Payment record was not found.");
    error.statusCode = 404;
    throw error;
  }

  if (order.status === "PAID") {
    return { order, alreadyFulfilled: true };
  }

  const cohort = await Cohort.findById(order.cohortId);
  const course = order.courseId ? await Course.findById(order.courseId) : null;
  const pack = order.packageId ? await Package.findById(order.packageId) : null;
  const courseSlugs = pack ? pack.courseSlugs : [course?.slug].filter(Boolean);
  const courseDocs = await Course.find({ slug: { $in: courseSlugs }, published: true });

  let user = await User.findOne({ email: order.email }).select("+passwordHash");
  let temporaryPassword = "";
  let accountCreated = false;

  if (!user) {
    temporaryPassword = generateTemporaryPassword();
    user = await User.create({
      firstName: order.firstName,
      lastName: order.lastName,
      email: order.email,
      passwordHash: await bcryptjs.hash(temporaryPassword, 12),
      role: "STUDENT",
      studentId: await nextStudentId(),
      whatsapp: order.whatsapp,
      location: order.location,
      mustChangePassword: true,
      profileCompleted: false,
      emailVerifiedAt: new Date(),
      passwordChangedAt: null,
    });
    accountCreated = true;
  } else if (!user.isActive) {
    const error = new Error("This account is unavailable. Please contact ASCES support.");
    error.statusCode = 403;
    throw error;
  } else {
    if (!user.whatsapp) user.whatsapp = order.whatsapp;
    if (!user.location) user.location = order.location;
    await user.save();
  }

  const lines = order.kind === "CART" && order.items?.length
    ? order.items.map((item) => ({ courseId: item.courseId, learningMode: item.learningMode }))
    : courseDocs.map((item) => ({ courseId: item._id, learningMode: order.learningMode }));

  for (const item of lines) {
    if (!item.courseId) continue;
    await Enrollment.updateOne(
      {
        userId: user._id,
        courseId: item.courseId,
        cohortId: cohort._id,
        learningMode: item.learningMode,
      },
      {
        $setOnInsert: {
          userId: user._id,
          courseId: item.courseId,
          cohortId: cohort._id,
          packageId: pack?._id || null,
          orderId: order._id,
          learningMode: item.learningMode,
          status: "ACTIVE",
          enrolledAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  order.status = "PAID";
  order.userId = user._id;
  order.accountCreated = accountCreated;
  order.paidAt = new Date();

  const title = order.kind === "CART"
    ? order.items.map((item) => item.title).filter(Boolean).join(", ")
    : pack?.title || course?.title || "ASCES course";

  try {
    await sendTemplateEmail({
      to: user.email,
      subject: `ASCES receipt — ${title}`,
      template: receiptHtml({
        firstName: user.firstName,
        title,
        amount: order.amount,
        cohortName: cohort?.name || "",
        learningMode: order.learningMode,
        reference: order.reference,
        temporaryPassword,
        studentId: user.studentId || "",
      }),
    });
    order.emailSent = true;
  } catch (error) {
    console.error("Enrollment receipt email failed:", error.message);
    order.emailSent = false;
  }

  await order.save();
  return { order, accountCreated, emailSent: order.emailSent, alreadyFulfilled: false };
};
