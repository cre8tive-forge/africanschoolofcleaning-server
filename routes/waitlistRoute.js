import express from "express";
import rateLimit from "express-rate-limit";
import validator from "validator";
import { Waitlist } from "../models/Waitlist.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";
import { waitlistApplicant, waitlistNotice } from "../config/emailTemplates.js";
import { isAfricanPlace } from "../data/africanCountries.js";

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
  const name = text(req.body?.name, 160);
  const email = text(req.body?.email, 180).toLowerCase();
  const whatsapp = text(req.body?.whatsapp, 40);
  const callNumber = text(req.body?.callNumber, 40);
  const country = text(req.body?.country, 80);
  const location = text(req.body?.location, 160);
  const source = text(req.body?.source, 180);
  if (name.length < 2)
    return res.status(400).json({ error: true, message: "Enter your name." });
  if (!validator.isEmail(email))
    return res
      .status(400)
      .json({ error: true, message: "Enter a valid email address." });
  if (whatsapp.length < 8 || callNumber.length < 8) {
    return res
      .status(400)
      .json({
        error: true,
        message: "Enter a WhatsApp number and a call number.",
      });
  }
  if (!isAfricanPlace(country, location))
    return res
      .status(400)
      .json({ error: true, message: "Select your country, then select a state in that country." });

  const existing = await Waitlist.findOne({ email }).select("_id").lean();
  if (existing) {
    return res.status(409).json({
      error: true,
      code: "ALREADY_JOINED",
      message: "This email is already on the waitlist.",
    });
  }

  let entry;
  try {
    entry = await Waitlist.create({
      name,
      email,
      whatsapp,
      callNumber,
      country,
      location,
      source,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        error: true,
        code: "ALREADY_JOINED",
        message: "This email is already on the waitlist.",
      });
    }
    throw error;
  }
  const variables = {
    NAME: name,
    EMAIL: email,
    WHATSAPP: whatsapp,
    CALL: callNumber,
    COUNTRY: country,
    LOCATION: location,
    SOURCE: source || "ASCES website",
  };
  try {
    await sendTemplateEmail({
      to: email,
      subject: "You have joined the ASCES waitlist",
      template: waitlistApplicant,
      variables,
    });
  } catch (error) {
    console.error("Waitlist applicant email failed:", error.message);
  }
  const school = String(process.env.COMPANY_MAIL || "").replace(/'/g, "");
  if (validator.isEmail(school)) {
    sendTemplateEmail({
      to: school,
      subject: `Waitlist: ${name}`,
      template: waitlistNotice,
      variables,
    }).catch(() => {});
  }
  return res
    .status(201)
    .json({
      error: false,
      message: "You have joined the waitlist.",
      id: entry._id,
    });
});

export default router;
