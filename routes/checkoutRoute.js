import crypto from "node:crypto";
import express from "express";
import axios from "axios";
import { checkoutRateLimiter } from "../middleware/checkoutRateLimiter.js";
import { fulfillOrder } from "../library/fulfillOrder.js";
import { verifyConsultationReference } from "./consultationRoute.js";
import { bankDetails, prepareOrder } from "../library/prepareOrder.js";
import { Order } from "../models/Order.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";
import { enrolmentTransfer } from "../config/emailTemplates.js";

const router = express.Router();
const clean = (value, max) => String(value || "").trim().slice(0, max);

const secretFor = (liveName, testName) =>
  process.env.NODE_ENV === "production" ? process.env[liveName] : process.env[testName];

const paystackSecret = () => secretFor("PAYSTACK_SECRET_KEY_LIVE", "PAYSTACK_SECRET_KEY_TEST");
const flutterwaveSecret = () => secretFor("FLUTTERWAVE_SECRET_KEY_LIVE", "FLUTTERWAVE_SECRET_KEY_TEST");

router.get("/methods", checkoutRateLimiter, (_req, res) => {
  const bank = bankDetails();
  return res.json({
    methods: [
      { id: "paystack", name: "Paystack", description: "Card, transfer, or USSD" },
      { id: "flutterwave", name: "Flutterwave", description: "Card, transfer, or USSD" },
      {
        id: "bank",
        name: "Bank transfer",
        description: bank ? "Send proof on WhatsApp" : "Bank details are not configured yet",
        available: Boolean(bank),
      },
    ],
  });
});

router.post("/initiate", checkoutRateLimiter, async (req, res) => {
  try {
    const provider = clean(req.body?.provider, 20).toLowerCase();
    if (!["paystack", "flutterwave", "bank"].includes(provider)) {
      return res.status(400).json({ error: true, message: "Choose a payment method." });
    }

    const { order } = await prepareOrder(req.body, provider);

    if (provider === "bank") {
      const bank = bankDetails();
      if (!bank) {
        order.status = "FAILED";
        await order.save();
        return res.status(503).json({
          error: true,
          message: "Bank transfer is not configured yet. Choose another payment method.",
        });
      }
      order.status = "AWAITING_PROOF";
      await order.save();
      const text = `ASCES payment proof. Reference ${order.reference}. Amount NGN ${order.amount}.`;
      try {
        await sendTemplateEmail({
          to: order.email,
          subject: `ASCES transfer reference ${order.reference}`,
          template: enrolmentTransfer,
          variables: {
            FIRSTNAME: order.firstName,
            AMOUNT: `NGN ${order.amount}`,
            BANK_NAME: bank.bankName,
            ACCOUNT_NAME: bank.accountName,
            ACCOUNT_NUMBER: bank.accountNumber,
            REFERENCE: order.reference,
            WHATSAPP: bank.whatsapp,
          },
        });
      } catch (error) {
        console.error("Bank instruction email failed:", error.message);
      }
      return res.status(201).json({
        provider,
        reference: order.reference,
        amount: order.amount,
        email: order.email,
        bank,
        whatsappUrl: `https://wa.me/${bank.whatsapp}?text=${encodeURIComponent(text)}`,
      });
    }

    if (provider === "flutterwave") {
      if (!flutterwaveSecret()) {
        order.status = "FAILED";
        await order.save();
        return res.status(503).json({ error: true, message: "Flutterwave is not configured." });
      }
      return res.status(201).json({
        provider,
        reference: order.reference,
        amount: order.amount,
        email: order.email,
        name: `${order.firstName} ${order.lastName}`,
        phone: order.whatsapp,
      });
    }

    const secret = paystackSecret();
    if (!secret) {
      order.status = "FAILED";
      await order.save();
      return res.status(503).json({ error: true, message: "Paystack is not configured." });
    }

    const { data } = await axios.post(
      "https://api.paystack.co/transaction/initialize",
      {
        email: order.email,
        amount: Math.round(order.amount * 100),
        currency: "NGN",
        reference: order.reference,
        metadata: { orderId: String(order._id) },
      },
      { headers: { Authorization: `Bearer ${secret}` }, timeout: 15000 },
    );

    if (!data?.status) {
      order.status = "FAILED";
      await order.save();
      return res.status(502).json({ error: true, message: "Payment could not be started." });
    }

    return res.status(201).json({
      provider,
      reference: order.reference,
      amount: order.amount,
      email: order.email,
      accessCode: data.data.access_code,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status >= 500) console.error("Checkout initiate error:", error.response?.data?.message || error.message);
    return res.status(status).json({
      error: true,
      message: status >= 500 ? "Checkout could not be started. Please try again." : error.message,
    });
  }
});

const assertAmount = (order, paid, currency) => {
  const expected = Math.round(Number(order.amount));
  const received = Math.round(Number(paid));
  if (received !== expected || String(currency || "").toUpperCase() !== "NGN") {
    const error = new Error("The paid amount does not match this enrolment.");
    error.statusCode = 409;
    throw error;
  }
};

const verifyPaystack = async (reference) => {
  const { data } = await axios.get(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${paystackSecret()}` }, timeout: 15000 },
  );
  if (!data?.status || data.data?.status !== "success") {
    const error = new Error("The Paystack payment was not successful.");
    error.statusCode = 402;
    throw error;
  }
  const order = await Order.findOne({ reference });
  if (!order || order.gateway !== "paystack") {
    const error = new Error("Payment record was not found.");
    error.statusCode = 404;
    throw error;
  }
  assertAmount(order, data.data.amount / 100, data.data.currency);
  return fulfillOrder(reference);
};

const verifyFlutterwave = async (reference, transactionId) => {
  const id = clean(transactionId, 40);
  if (!/^\d+$/.test(id)) {
    const error = new Error("Flutterwave transaction id is missing.");
    error.statusCode = 400;
    throw error;
  }
  const { data } = await axios.get(
    `https://api.flutterwave.com/v3/transactions/${id}/verify`,
    { headers: { Authorization: `Bearer ${flutterwaveSecret()}` }, timeout: 15000 },
  );
  const charge = data?.data;
  if (!data?.status || String(charge?.status || "").toLowerCase() !== "successful") {
    const error = new Error("The Flutterwave payment was not successful.");
    error.statusCode = 402;
    throw error;
  }
  if (charge.tx_ref !== reference) {
    const error = new Error("This payment does not match the enrolment reference.");
    error.statusCode = 409;
    throw error;
  }
  const order = await Order.findOne({ reference });
  if (!order || order.gateway !== "flutterwave") {
    const error = new Error("Payment record was not found.");
    error.statusCode = 404;
    throw error;
  }
  assertAmount(order, charge.amount, charge.currency);
  return fulfillOrder(reference);
};

router.post("/verify", checkoutRateLimiter, async (req, res) => {
  try {
    const reference = clean(req.body?.reference, 80);
    const order = await Order.findOne({ reference });
    if (!order) return res.status(404).json({ error: true, message: "Payment record was not found." });
    if (order.gateway === "bank") {
      return res.status(403).json({
        error: true,
        message: "Bank transfers are confirmed by ASCES after the receipt is checked.",
      });
    }

    const result =
      order.gateway === "flutterwave"
        ? await verifyFlutterwave(reference, req.body?.transactionId)
        : await verifyPaystack(reference);

    return res.json({
      error: false,
      message: result.accountCreated
        ? "Payment received. Check your email for the receipt and temporary password."
        : result.alreadyFulfilled
          ? "This payment was already confirmed."
          : "Payment received. The course has been added to your account.",
      accountCreated: Boolean(result.accountCreated),
      emailSent: Boolean(result.emailSent),
      reference,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status >= 500) console.error("Checkout verify error:", error.message);
    return res.status(status).json({
      error: true,
      message: status >= 500 ? "Payment could not be confirmed yet." : error.message,
    });
  }
});

export const paystackWebhook = async (req, res) => {
  try {
    const secret = paystackSecret();
    const signature = req.get("x-paystack-signature") || "";
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
    const expected = crypto.createHmac("sha512", secret || "").update(rawBody).digest("hex");
    const valid =
      signature &&
      expected.length === signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
    if (!valid) return res.sendStatus(401);
    const payload = JSON.parse(rawBody.toString("utf8"));
    if (payload.event === "charge.success" && payload.data?.reference) {
      const reference = payload.data.reference;
      if (String(reference).startsWith("ASCES-CON-")) {
        await verifyConsultationReference(reference);
      } else {
        await verifyPaystack(reference);
      }
    }
    return res.sendStatus(200);
  } catch (error) {
    console.error("Paystack webhook error:", error.message);
    return res.sendStatus(200);
  }
};

export default router;
