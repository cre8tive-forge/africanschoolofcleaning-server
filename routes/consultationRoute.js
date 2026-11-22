import express from "express";
import rateLimit from "express-rate-limit";
import axios from "axios";
import validator from "validator";
import { nanoid } from "nanoid";
import Consultation from "../models/Consultation.js";
import { bankDetails } from "../library/prepareOrder.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

const router = express.Router();
const FEE = 500000;

const formLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: true, message: "Too many payment attempts. Please wait and try again." },
});

const text = (value, max) => String(value || "").trim().slice(0, max);
const list = (value) =>
  (Array.isArray(value) ? value : [])
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 20);

const secretFor = (liveName, testName) =>
  process.env.NODE_ENV === "production" ? process.env[liveName] : process.env[testName];
const paystackSecret = () => secretFor("PAYSTACK_SECRET_KEY_LIVE", "PAYSTACK_SECRET_KEY_TEST");
const flutterwaveSecret = () => secretFor("FLUTTERWAVE_SECRET_KEY_LIVE", "FLUTTERWAVE_SECRET_KEY_TEST");

const applicationFrom = (body) => {
  const fullName = text(body?.fullName, 120);
  const email = text(body?.email, 160).toLowerCase();
  const whatsappNumber = text(body?.whatsappNumber, 40);
  const companyName = text(body?.companyName, 160);
  const country = text(body?.country, 80);
  const city = text(body?.city, 80);
  const yearsOperational = text(body?.yearsOperational, 40);
  const teamSize = text(body?.teamSize, 40);
  const businessStage = text(body?.businessStage, 80);
  const services = list(body?.services);
  const businessProgress = text(body?.businessProgress, 4000);
  const mainChallenges = text(body?.mainChallenges, 4000);
  const desiredOutcome = text(body?.desiredOutcome, 4000);
  const supportAreas = list(body?.supportAreas);
  const sessionMode = text(body?.sessionMode, 80);
  const travelRequired = text(body?.travelRequired, 120);

  if (fullName.length < 2) return { error: "Enter your full name." };
  if (!validator.isEmail(email)) return { error: "Enter a valid email address." };
  if (!/^\+?[0-9]{8,15}$/.test(whatsappNumber.replace(/[\s-]/g, ""))) {
    return { error: "Enter a valid WhatsApp number, including the country code." };
  }
  if (!companyName) return { error: "Enter the company name." };
  if (!country || !yearsOperational || !businessStage || !sessionMode || !travelRequired) {
    return { error: "Complete the consultation form." };
  }
  if (!services.length) return { error: "Select at least one cleaning service." };
  if (!supportAreas.length) return { error: "Select at least one support area." };
  if (businessProgress.length < 5) return { error: "Describe what you have done so far in your business." };
  if (mainChallenges.length < 5) return { error: "Describe the main challenges." };

  return {
    value: {
      fullName,
      email,
      whatsappNumber,
      companyName,
      country,
      city,
      yearsOperational,
      teamSize,
      businessStage,
      services,
      businessProgress,
      mainChallenges,
      desiredOutcome,
      supportAreas,
      sessionMode,
      travelRequired,
      consultationFee: FEE,
      currency: "NGN",
    },
  };
};

const inbox = () => String(process.env.COMPANY_MAIL || "").replace(/'/g, "");

const sendConfirmation = async (application) => {
  await sendTemplateEmail({
    to: application.email,
    subject: "Your ASCES consultation payment is confirmed",
    template: `<p>Hello {{NAME}},</p>
      <p>We have received your payment of <strong>NGN 500,000</strong> for the Ultimate Elite Cleaning Consultation.</p>
      <p>Your reference is <strong>{{REFERENCE}}</strong>.</p>
      <p>The ASCES team will contact you at this email address with more information and the next steps for your consultation.</p>
      <p>ASCES Africa</p>`,
    variables: { NAME: application.fullName, REFERENCE: application.paymentReference },
  });
  const school = inbox();
  if (validator.isEmail(school)) {
    await sendTemplateEmail({
      to: school,
      subject: `Paid consultation: ${application.companyName}`,
      template:
        "<p>{{NAME}} ({{EMAIL}}, {{PHONE}}) paid for a consultation.</p><p>Company: {{COMPANY}}<br/>Reference: {{REFERENCE}}</p>",
      variables: {
        NAME: application.fullName,
        EMAIL: application.email,
        PHONE: application.whatsappNumber,
        COMPANY: application.companyName,
        REFERENCE: application.paymentReference,
      },
    }).catch(() => {});
  }
};

export const confirmConsultationPayment = async (application) => {
  if (application.paymentStatus === "paid") return application;
  application.paymentStatus = "paid";
  application.status = "new";
  application.bookingStatus = "pending";
  await application.save();
  try {
    await sendConfirmation(application);
  } catch (error) {
    console.error("Consultation confirmation email failed:", error.message);
  }
  return application;
};

router.post("/initiate", formLimiter, async (req, res) => {
  const provider = text(req.body?.provider, 20).toLowerCase();
  if (!["paystack", "flutterwave", "bank"].includes(provider)) {
    return res.status(400).json({ error: true, message: "Choose a payment method." });
  }
  const parsed = applicationFrom(req.body);
  if (parsed.error) return res.status(400).json({ error: true, message: parsed.error });

  const reference = `ASCES-CON-${nanoid(12)}`;
  const application = await Consultation.create({
    ...parsed.value,
    paymentReference: reference,
    gateway: provider,
    paymentStatus: "pending",
    status: "awaiting-payment",
    bookingStatus: "pending",
  });

  if (provider === "bank") {
    const bank = bankDetails();
    if (!bank) {
      application.paymentStatus = "unpaid";
      application.status = "cancelled";
      await application.save();
      return res.status(503).json({
        error: true,
        message: "Bank transfer is not configured yet. Choose another payment method.",
      });
    }
    const textMessage = `ASCES consultation payment. Reference ${reference}. Amount NGN ${FEE}.`;
    sendTemplateEmail({
      to: application.email,
      subject: `ASCES consultation transfer ${reference}`,
      template: `<p>Hello {{NAME}},</p>
        <p>Transfer <strong>NGN ${FEE}</strong> to ${bank.bankName}, ${bank.accountName}, ${bank.accountNumber}.</p>
        <p>Use reference <strong>${reference}</strong> and send the receipt on WhatsApp ${bank.whatsapp}. Your consultation is confirmed after ASCES checks the receipt, and we will then contact you with the next steps.</p>`,
      variables: { NAME: application.fullName },
    }).catch(() => {});
    return res.status(201).json({
      provider,
      reference,
      amount: FEE,
      email: application.email,
      bank,
      whatsappUrl: `https://wa.me/${bank.whatsapp}?text=${encodeURIComponent(textMessage)}`,
    });
  }

  if (provider === "flutterwave") {
    if (!flutterwaveSecret()) {
      application.status = "cancelled";
      await application.save();
      return res.status(503).json({ error: true, message: "Flutterwave is not configured." });
    }
    return res.status(201).json({
      provider,
      reference,
      amount: FEE,
      email: application.email,
      name: application.fullName,
      phone: application.whatsappNumber,
    });
  }

  const secret = paystackSecret();
  if (!secret) {
    application.status = "cancelled";
    await application.save();
    return res.status(503).json({ error: true, message: "Paystack is not configured." });
  }

  try {
    const { data } = await axios.post(
      "https://api.paystack.co/transaction/initialize",
      {
        email: application.email,
        amount: FEE * 100,
        currency: "NGN",
        reference,
        metadata: { consultationId: String(application._id) },
      },
      { headers: { Authorization: `Bearer ${secret}` }, timeout: 15000 },
    );
    if (!data?.status) {
      application.status = "cancelled";
      await application.save();
      return res.status(502).json({ error: true, message: "Payment could not be started." });
    }
    return res.status(201).json({
      provider,
      reference,
      amount: FEE,
      email: application.email,
    });
  } catch (error) {
    application.status = "cancelled";
    await application.save();
    console.error("Consultation Paystack error:", error.response?.data?.message || error.message);
    return res.status(502).json({ error: true, message: "Payment could not be started." });
  }
});

export const verifyConsultationReference = async (reference, transactionId) => {
  const application = await Consultation.findOne({ paymentReference: reference });
  if (!application || application.gateway === "bank") return null;
  if (application.paymentStatus === "paid") return application;
  if (application.gateway === "flutterwave") {
    const id = text(transactionId, 40);
    if (!/^\d+$/.test(id)) {
      const error = new Error("Flutterwave transaction id is missing.");
      error.statusCode = 400;
      throw error;
    }
    const { data } = await axios.get(`https://api.flutterwave.com/v3/transactions/${id}/verify`, {
      headers: { Authorization: `Bearer ${flutterwaveSecret()}` },
      timeout: 15000,
    });
    const charge = data?.data;
    if (!data?.status || String(charge?.status || "").toLowerCase() !== "successful") {
      const error = new Error("The Flutterwave payment was not successful.");
      error.statusCode = 402;
      throw error;
    }
    if (charge.tx_ref !== reference || Math.round(Number(charge.amount)) !== FEE || String(charge.currency).toUpperCase() !== "NGN") {
      const error = new Error("This payment does not match the consultation fee.");
      error.statusCode = 409;
      throw error;
    }
  } else {
    const { data } = await axios.get(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecret()}` }, timeout: 15000 },
    );
    if (!data?.status || data.data?.status !== "success") {
      const error = new Error("The Paystack payment was not successful.");
      error.statusCode = 402;
      throw error;
    }
    if (Math.round(Number(data.data.amount) / 100) !== FEE || String(data.data.currency).toUpperCase() !== "NGN") {
      const error = new Error("This payment does not match the consultation fee.");
      error.statusCode = 409;
      throw error;
    }
  }
  return confirmConsultationPayment(application);
};

router.post("/verify", formLimiter, async (req, res) => {
  const reference = text(req.body?.reference, 80);
  try {
    const application = await Consultation.findOne({ paymentReference: reference });
    if (!application) return res.status(404).json({ error: true, message: "Payment record was not found." });
    if (application.gateway === "bank") {
      return res.status(403).json({
        error: true,
        message: "Bank transfers are confirmed by ASCES after the receipt is checked.",
      });
    }
    await verifyConsultationReference(reference, req.body?.transactionId);
    return res.json({
      error: false,
      message: "Payment received. A confirmation has been sent to your email. The ASCES team will contact you with the next steps.",
    });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status >= 500) console.error("Consultation verify error:", error.message);
    return res.status(status).json({
      error: true,
      message: status >= 500 ? "Payment could not be confirmed yet. Do not pay again." : error.message,
    });
  }
});

router.post("/store", formLimiter, async (req, res) => {
  const parsed = applicationFrom(req.body);
  if (parsed.error) return res.status(400).json({ error: true, message: parsed.error });
  const social = {
    facebook: text(req.body?.facebook, 200),
    instagram: text(req.body?.instagram, 200),
    tiktok: text(req.body?.tiktok, 200),
    linkedin: text(req.body?.linkedin, 200),
    website: text(req.body?.website, 300),
  };
  const application = await Consultation.create({
    ...parsed.value,
    ...social,
    consultationFee: 0,
    paymentStatus: "unpaid",
    status: "new",
  });
  const school = inbox();
  const details = `<p>Name: {{NAME}}<br/>Email: {{EMAIL}}<br/>WhatsApp: {{PHONE}}<br/>Company: {{COMPANY}}<br/>Website: {{WEBSITE}}<br/>Facebook: {{FACEBOOK}}<br/>Instagram: {{INSTAGRAM}}<br/>TikTok: {{TIKTOK}}<br/>LinkedIn: {{LINKEDIN}}</p><p><strong>What they have done so far</strong><br/>{{PROGRESS}}</p><p>{{CHALLENGES}}</p>`;
  const variables = {
    NAME: application.fullName,
    EMAIL: application.email,
    PHONE: application.whatsappNumber,
    COMPANY: application.companyName,
    WEBSITE: application.website || "Not provided",
    FACEBOOK: application.facebook || "Not provided",
    INSTAGRAM: application.instagram || "Not provided",
    TIKTOK: application.tiktok || "Not provided",
    LINKEDIN: application.linkedin || "Not provided",
    PROGRESS: application.businessProgress || "Not provided",
    CHALLENGES: application.mainChallenges,
  };
  try {
    await sendTemplateEmail({
      to: application.email,
      subject: "We received your ASCES consultation request",
      template: `<p>Hello {{NAME}},</p><p>Thank you for applying for an ASCES consultation. We will review your application and then arrange a call with you to discuss the next step.</p><p>ASCES Africa</p>`,
      variables,
    });
  } catch (error) {
    console.error("Consultation applicant email failed:", error.message);
  }
  if (validator.isEmail(school)) {
    sendTemplateEmail({
      to: school,
      subject: `Consultation request: ${application.companyName}`,
      template: details,
      variables,
    }).catch(() => {});
  }
  return res.status(201).json({
    error: false,
    message: "Your consultation request has been received. We will review it and contact you.",
  });
});

export default router;
