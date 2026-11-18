import express from "express";
import rateLimit from "express-rate-limit";
import validator from "validator";
import { Contact } from "../models/Contact.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

const router = express.Router();

const formLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: true, message: "Too many messages. Please wait and try again." },
});

router.post("/store", formLimiter, async (req, res) => {
  const fullname = String(req.body?.name || req.body?.fullname || "").trim().slice(0, 120);
  const email = String(req.body?.email || "").trim().toLowerCase();
  const number = String(req.body?.phone || req.body?.number || "").trim().slice(0, 40);
  const subject = String(req.body?.subject || "General Enquiry").trim().slice(0, 120);
  const message = String(req.body?.message || "").trim().slice(0, 4000);

  if (fullname.length < 2) {
    return res.status(400).json({ error: true, message: "Enter your name." });
  }
  if (!validator.isEmail(email)) {
    return res.status(400).json({ error: true, message: "Enter a valid email address." });
  }
  if (number.length < 7) {
    return res.status(400).json({ error: true, message: "Enter a phone number." });
  }
  if (message.length < 5) {
    return res.status(400).json({ error: true, message: "Enter a message." });
  }

  await Contact.create({ fullname, email, number, subject, message });

  const inbox = String(process.env.COMPANY_MAIL || "").replace(/'/g, "");
  if (validator.isEmail(inbox)) {
    sendTemplateEmail({
      to: inbox,
      subject: `Website message: ${subject}`,
      template:
        "<p><strong>{{NAME}}</strong> ({{EMAIL}}, {{PHONE}}) sent a message from the contact form.</p><p>Subject: {{SUBJECT}}</p><p>{{MESSAGE}}</p>",
      variables: {
        NAME: fullname,
        EMAIL: email,
        PHONE: number,
        SUBJECT: subject,
        MESSAGE: message,
      },
    }).catch(() => {});
  }

  return res.status(201).json({
    error: false,
    message: "Your message has been sent. The ASCES team will reply to you.",
  });
});

export default router;
