import validator from "validator";
import { nanoid } from "nanoid";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { Enrollment } from "../models/Enrollment.js";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";

const clean = (value, max) => String(value || "").trim().slice(0, max);

const cohortIsOpen = (cohort, now = new Date()) =>
  cohort.status === "PUBLISHED" &&
  now >= new Date(cohort.registrationOpensAt) &&
  now <= new Date(cohort.registrationClosesAt);

export const bankDetails = () => {
  const whatsapp = String(process.env.PAYMENT_WHATSAPP || "").replace(/[^\d]/g, "");
  const bankName = String(process.env.BANK_NAME || "").trim();
  const accountName = String(process.env.BANK_ACCOUNT_NAME || "").trim();
  const accountNumber = String(process.env.BANK_ACCOUNT_NUMBER || "").trim();
  if (!whatsapp || !bankName || !accountName || !accountNumber) return null;
  return { bankName, accountName, accountNumber, whatsapp };
};

export const prepareOrder = async (body, gateway) => {
  const firstName = clean(body?.firstName, 80);
  const lastName = clean(body?.lastName, 80);
  const email = clean(body?.email, 254).toLowerCase();
  const whatsapp = clean(body?.whatsapp, 20).replace(/[\s-]/g, "");
  const location = clean(body?.location, 120);
  const slug = clean(body?.slug, 80).toLowerCase();
  const cohortSlug = clean(body?.cohortSlug, 80).toLowerCase();
  const learningMode = clean(body?.learningMode, 20).toUpperCase();
  const kind = clean(body?.kind, 20).toUpperCase();

  if (!firstName || !lastName) {
    const error = new Error("Enter the student's first and last name.");
    error.statusCode = 400;
    throw error;
  }
  if (!validator.isEmail(email)) {
    const error = new Error("Enter a valid email address.");
    error.statusCode = 400;
    throw error;
  }
  if (!/^\+?[0-9]{8,15}$/.test(whatsapp)) {
    const error = new Error("Enter a valid WhatsApp number, including the country code.");
    error.statusCode = 400;
    throw error;
  }
  if (location.length < 2) {
    const error = new Error("Enter a location.");
    error.statusCode = 400;
    throw error;
  }
  if (!["ONLINE", "PHYSICAL"].includes(learningMode)) {
    const error = new Error("Choose online or physical learning.");
    error.statusCode = 400;
    throw error;
  }
  if (!["COURSE", "PACKAGE"].includes(kind)) {
    const error = new Error("Choose a course or a package.");
    error.statusCode = 400;
    throw error;
  }

  const [course, pack, cohort] = await Promise.all([
    kind === "COURSE" ? Course.findOne({ slug, published: true, enrollmentOpen: true }) : null,
    kind === "PACKAGE" ? Package.findOne({ slug, published: true, enrollmentOpen: true }) : null,
    Cohort.findOne({ slug: cohortSlug, status: "PUBLISHED" }),
  ]);

  const offer = kind === "COURSE" ? course : pack;
  if (!offer) {
    const error = new Error("That course is not open for enrolment.");
    error.statusCode = 404;
    throw error;
  }
  if (!cohort || cohort.schoolSlug !== offer.schoolSlug) {
    const error = new Error("Choose a cohort for this course.");
    error.statusCode = 400;
    throw error;
  }
  if (!cohortIsOpen(cohort)) {
    const error = new Error("Registration for that cohort is not open.");
    error.statusCode = 400;
    throw error;
  }
  if (offer.schoolSlug === "cleaning-business" && learningMode !== "ONLINE") {
    const error = new Error("The School of Cleaning Business is online only.");
    error.statusCode = 400;
    throw error;
  }
  if (!cohort.learningModes.includes(learningMode) && offer.schoolSlug !== "professional-cleaning") {
    const error = new Error("That learning mode is not offered for this cohort.");
    error.statusCode = 400;
    throw error;
  }
  if (
    offer.schoolSlug === "professional-cleaning" &&
    !["ONLINE", "PHYSICAL"].includes(learningMode)
  ) {
    const error = new Error("Choose online or physical learning.");
    error.statusCode = 400;
    throw error;
  }
  if (!Number.isFinite(offer.price) || offer.price <= 0) {
    const error = new Error("This course does not have a payable fee yet.");
    error.statusCode = 400;
    throw error;
  }

  const courseSlugs = kind === "PACKAGE" ? pack.courseSlugs : [course.slug];
  const courseDocs = await Course.find({ slug: { $in: courseSlugs } });
  const existingUser = await User.findOne({ email });
  if (existingUser && kind === "COURSE") {
    const already = await Enrollment.findOne({
      userId: existingUser._id,
      cohortId: cohort._id,
      courseId: { $in: courseDocs.map((item) => item._id) },
      status: "ACTIVE",
    });
    if (already) {
      const error = new Error("This account is already enrolled in that course for the selected cohort.");
      error.statusCode = 409;
      throw error;
    }
  }

  const order = await Order.create({
    reference: `ASCES-${nanoid(12)}`,
    email,
    firstName,
    lastName,
    whatsapp,
    location,
    kind,
    courseId: course?._id || null,
    packageId: pack?._id || null,
    cohortId: cohort._id,
    learningMode,
    amount: offer.price,
    currency: "NGN",
    gateway,
    status: "PENDING",
  });

  return { order, offer };
};
