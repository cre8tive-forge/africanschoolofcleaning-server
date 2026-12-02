import express from "express";
import rateLimit from "express-rate-limit";
import validator from "validator";
import { EventWaitlist } from "../models/EventWaitlist.js";
import { eventListByKey } from "../data/eventLists.js";
import { isAfricanPlace } from "../data/africanCountries.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";
import {
  eventWaitlistApplicant,
  eventWaitlistNotice,
} from "../config/emailTemplates.js";

const router = express.Router();
const text = (value, max) =>
  String(value || "")
    .trim()
    .slice(0, max);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: true,
    message: "Too many requests. Please wait and try again.",
  },
});

router.post("/store", limiter, async (req, res) => {
  const listKey = text(req.body?.listKey, 80);
  const event = eventListByKey(listKey);
  if (!event) {
    return res.status(400).json({ error: true, message: "That event waitlist was not found." });
  }

  const name = text(req.body?.name, 160);
  const email = text(req.body?.email, 180).toLowerCase();
  const whatsapp = text(req.body?.whatsapp, 40);
  const country = text(req.body?.country, 80);
  const location = text(req.body?.location, 160);
  const companyName = text(req.body?.companyName, 180);
  const attendanceMode = text(req.body?.attendanceMode, 40);
  const source = text(req.body?.source, 180);

  if (name.length < 2) {
    return res.status(400).json({ error: true, message: "Enter your name." });
  }
  if (!validator.isEmail(email)) {
    return res.status(400).json({ error: true, message: "Enter a valid email address." });
  }
  if (whatsapp.length < 8) {
    return res.status(400).json({ error: true, message: "Enter a WhatsApp number." });
  }
  if (!isAfricanPlace(country, location)) {
    return res
      .status(400)
      .json({ error: true, message: "Select your country, then select a state in that country." });
  }
  if (companyName.length < 2) {
    return res.status(400).json({ error: true, message: "Enter the name of your cleaning company." });
  }
  if (event.attendanceChoice && !["Physical", "Virtual"].includes(attendanceMode)) {
    return res
      .status(400)
      .json({ error: true, message: "Choose whether you will attend physically or virtually." });
  }

  const existing = await EventWaitlist.findOne({ listKey, email }).select("_id").lean();
  if (existing) {
    return res.status(409).json({
      error: true,
      code: "ALREADY_JOINED",
      message: "This email is already registered for this event.",
    });
  }

  let entry;
  try {
    entry = await EventWaitlist.create({
      listKey,
      name,
      email,
      whatsapp,
      country,
      location,
      companyName,
      attendanceMode: event.attendanceChoice ? attendanceMode : "",
      source: source || event.shortTitle,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        error: true,
        code: "ALREADY_JOINED",
        message: "This email is already registered for this event.",
      });
    }
    throw error;
  }

  const attendanceLine = event.attendanceChoice
    ? `Attendance: ${attendanceMode}<br />`
    : "";
  const variables = {
    NAME: name,
    EMAIL: email,
    WHATSAPP: whatsapp,
    COUNTRY: country,
    LOCATION: location,
    COMPANY: companyName,
    EVENT: `${event.title}${event.edition ? ` — ${event.edition}` : ""}`,
    DATE: event.dateLabel,
    ATTENDANCE_LINE: attendanceLine,
    SOURCE: source || event.shortTitle,
  };

  try {
    await sendTemplateEmail({
      to: email,
      subject: `You are registered for ${event.shortTitle}`,
      template: eventWaitlistApplicant,
      variables,
    });
  } catch (error) {
    console.error("Event waitlist applicant email failed:", error.message);
  }

  const school = String(process.env.COMPANY_MAIL || "").replace(/'/g, "");
  if (validator.isEmail(school)) {
    sendTemplateEmail({
      to: school,
      subject: `Event waitlist: ${event.shortTitle} — ${name}`,
      template: eventWaitlistNotice,
      variables,
    }).catch(() => {});
  }

  return res.status(201).json({
    error: false,
    message: "You are registered to attend this event.",
    id: entry._id,
  });
});

export default router;
