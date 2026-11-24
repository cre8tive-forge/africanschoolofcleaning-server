import validator from "validator";
import { nanoid } from "nanoid";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { Enrollment } from "../models/Enrollment.js";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import { isAfricanPlace } from "../data/africanCountries.js";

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
  const country = clean(body?.country, 80);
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
  if (!isAfricanPlace(country, location)) {
    const error = new Error("Select your country, then select a state in that country.");
    error.statusCode = 400;
    throw error;
  }
  if (!["ONLINE", "PHYSICAL"].includes(learningMode)) {
    const error = new Error("Choose online or physical learning.");
    error.statusCode = 400;
    throw error;
  }
  if (!["COURSE", "PACKAGE", "CART"].includes(kind)) {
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
  if (kind !== "CART" && !offer) {
    const error = new Error("That course is not open for enrolment.");
    error.statusCode = 404;
    throw error;
  }
  if (kind === "CART") {
    if (!cohort) {
      const error = new Error("Choose a cohort for this course.");
      error.statusCode = 400;
      throw error;
    }
  } else if (!cohort || cohort.schoolSlug !== offer.schoolSlug) {
    const error = new Error("Choose a cohort for this course.");
    error.statusCode = 400;
    throw error;
  }
  if (kind !== "CART" && !cohortIsOpen(cohort)) {
    const error = new Error("Registration for that cohort is not open.");
    error.statusCode = 400;
    throw error;
  }
  if (kind !== "CART" && offer.schoolSlug === "cleaning-business" && learningMode !== "ONLINE") {
    const error = new Error("The School of Cleaning Business is online only.");
    error.statusCode = 400;
    throw error;
  }
  if (kind !== "CART" && !cohort.learningModes.includes(learningMode) && offer.schoolSlug !== "professional-cleaning") {
    const error = new Error("That learning mode is not offered for this cohort.");
    error.statusCode = 400;
    throw error;
  }
  if (
    kind !== "CART" &&
    offer.schoolSlug === "professional-cleaning" &&
    !["ONLINE", "PHYSICAL"].includes(learningMode)
  ) {
    const error = new Error("Choose online or physical learning.");
    error.statusCode = 400;
    throw error;
  }
  const modeAmount = (record, mode) => {
    const online = Number(record.onlinePrice || record.price) || 0;
    const physical = Number(record.physicalPrice) || 0;
    if (mode === "PHYSICAL") return physical > 0 ? physical : online;
    return online;
  };

  if (kind === "CART") {
    const requested = Array.isArray(body?.items) ? body.items : [];
    if (requested.length < 1) {
      const error = new Error("Select at least one course.");
      error.statusCode = 400;
      throw error;
    }
    const slugs = [...new Set(requested.map((item) => clean(item?.slug, 80).toLowerCase()).filter(Boolean))];
    const selectedCourses = await Course.find({ slug: { $in: slugs }, published: true, enrollmentOpen: true });
    if (selectedCourses.length !== slugs.length) {
      const error = new Error("One of the selected courses is not open for enrolment.");
      error.statusCode = 404;
      throw error;
    }
    const schoolSlug = selectedCourses[0].schoolSlug;
    if (selectedCourses.some((item) => item.schoolSlug !== schoolSlug)) {
      const error = new Error("Select courses from one school at a time.");
      error.statusCode = 400;
      throw error;
    }
    if (!cohort || cohort.schoolSlug !== schoolSlug || !cohortIsOpen(cohort)) {
      const error = new Error("Choose a cohort that is open for this school.");
      error.statusCode = 400;
      throw error;
    }
    const lines = requested.map((item) => {
      const course = selectedCourses.find((entry) => entry.slug === clean(item?.slug, 80).toLowerCase());
      const mode = clean(item?.learningMode, 20).toUpperCase();
      if (!course || !["ONLINE", "PHYSICAL"].includes(mode)) {
        const error = new Error("Choose online or physical for each course.");
        error.statusCode = 400;
        throw error;
      }
      if (schoolSlug === "cleaning-business" && mode !== "ONLINE") {
        const error = new Error("The School of Cleaning Business is online only.");
        error.statusCode = 400;
        throw error;
      }
      const amount = modeAmount(course, mode);
      if (amount <= 0) {
        const error = new Error(`${course.title} does not have a fee for that learning mode.`);
        error.statusCode = 400;
        throw error;
      }
      return { courseId: course._id, title: course.title, learningMode: mode, amount };
    });
    const order = await Order.create({
      reference: `ASCES-${nanoid(12)}`,
      email,
      firstName,
      lastName,
      whatsapp,
      country,
      location,
      kind: "CART",
      items: lines,
      courseId: lines[0].courseId,
      cohortId: cohort._id,
      learningMode: lines[0].learningMode,
      amount: lines.reduce((sum, line) => sum + line.amount, 0),
      currency: "NGN",
      gateway,
      status: "PENDING",
    });
    return { order, offer: { title: `${lines.length} courses`, price: order.amount } };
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
    country,
    location,
    kind,
    courseId: course?._id || null,
    packageId: pack?._id || null,
    cohortId: cohort._id,
    learningMode,
    amount: kind === "PACKAGE" ? offer.price : modeAmount(offer, learningMode),
    currency: "NGN",
    gateway,
    status: "PENDING",
  });

  return { order, offer };
};
