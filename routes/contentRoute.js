import express from "express";
import mongoose from "mongoose";
import validator from "validator";
import { Faq } from "../models/Faq.js";
import Gallery from "../models/Gallery.js";
import { Newsletter } from "../models/Newsletter.js";
import { Timestamp } from "../models/Timestamp.js";
import verifyToken from "../middleware/verifyToken.js";
import { requireContent } from "../library/access.js";
import { upload, uploadToCloudinary } from "../resources/multer.js";
import { checkoutRateLimiter } from "../middleware/checkoutRateLimiter.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

const touch = async (type) => {
  await Timestamp.updateOne({ type }, { $set: { updatedAt: new Date() } }, { upsert: true });
};

const welcome = `<p>Hello {{NAME}},</p><p>You are now on the ASCES Africa list. We will send news about courses, intakes, and school updates to this address.</p><p>ASCES Africa</p>`;

export const timestampRoute = express.Router();
timestampRoute.get("/:type/updatedAt", async (req, res) => {
  const type = String(req.params.type || "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
  const row = await Timestamp.findOne({ type });
  return res.json({ lastUpdated: row?.updatedAt ? new Date(row.updatedAt).getTime() : 0 });
});

export const faqRoute = express.Router();
faqRoute.get("/fetch", async (_req, res) => {
  const faqs = await Faq.find({ status: "published" }).sort({ category: 1, sortOrder: 1, createdAt: -1 });
  return res.json(faqs);
});
faqRoute.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.json({ error: false, faqs });
});
faqRoute.post("/store", verifyToken, requireContent, async (req, res) => {
  const question = String(req.body?.question || "").trim().slice(0, 300);
  const answer = String(req.body?.answer || "").trim().slice(0, 4000);
  const category = String(req.body?.category || "General").trim().slice(0, 80) || "General";
  const status = ["draft", "published", "archived"].includes(req.body?.status) ? req.body.status : "draft";
  if (!question || !answer) return res.status(400).json({ error: true, message: "Question and answer are required." });
  const last = await Faq.findOne({ category }).sort({ sortOrder: -1 }).lean();
  await Faq.create({ question, answer, category, status, sortOrder: last ? last.sortOrder + 1 : 0 });
  await touch("faq");
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.status(201).json({ error: false, message: "FAQ saved.", faqs });
});
faqRoute.put("/update", verifyToken, requireContent, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.body?.faqId)) return res.status(400).json({ error: true, message: "That FAQ could not be found." });
  const question = String(req.body?.question || "").trim().slice(0, 300);
  const answer = String(req.body?.answer || "").trim().slice(0, 4000);
  if (!question || !answer) return res.status(400).json({ error: true, message: "Question and answer are required." });
  await Faq.findByIdAndUpdate(req.body.faqId, {
    question,
    answer,
    category: String(req.body?.category || "General").trim().slice(0, 80),
  });
  await touch("faq");
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.json({ error: false, message: "FAQ updated.", faqs });
});
faqRoute.put("/status", verifyToken, requireContent, async (req, res) => {
  if (!["draft", "published", "archived"].includes(req.body?.status)) {
    return res.status(400).json({ error: true, message: "Choose draft, published, or archived." });
  }
  await Faq.findByIdAndUpdate(req.body.faqId, { status: req.body.status });
  await touch("faq");
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.json({ error: false, message: "FAQ status updated.", faqs });
});
faqRoute.put("/reorder", verifyToken, requireContent, async (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  await Promise.all(orderedIds.map((id, index) => Faq.findByIdAndUpdate(id, { sortOrder: index })));
  await touch("faq");
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.json({ error: false, message: "FAQ order saved.", faqs });
});
faqRoute.post("/delete", verifyToken, requireContent, async (req, res) => {
  await Faq.findByIdAndDelete(req.body?.faqId);
  await touch("faq");
  const faqs = await Faq.find().sort({ category: 1, sortOrder: 1, createdAt: -1 }).lean();
  return res.json({ error: false, message: "FAQ deleted.", faqs });
});

export const galleryRoute = express.Router();
galleryRoute.get("/fetch", async (_req, res) => {
  const items = await Gallery.find({ isPublished: true }).sort({ sortOrder: 1, createdAt: -1 }).lean();
  return res.json(items);
});
galleryRoute.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, items });
});
galleryRoute.post("/store", verifyToken, requireContent, upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: true, message: "Choose an image." });
  const title = String(req.body?.title || "").trim().slice(0, 160);
  const category = String(req.body?.category || "Campus").trim().slice(0, 80);
  let uploaded;
  try {
    uploaded = await uploadToCloudinary(req.file.buffer, "asces-gallery");
  } catch (error) {
    return res.status(502).json({ error: true, message: "The image could not be stored. Check the media service and try again." });
  }
  await Gallery.create({
    title,
    description: String(req.body?.description || "").trim().slice(0, 500),
    category,
    image: { url: uploaded.url, publicId: uploaded.public_id, alt: title || category },
    isPublished: req.body?.isPublished !== "false",
  });
  await touch("gallery");
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  return res.status(201).json({ error: false, message: "Image added to the gallery.", items });
});
galleryRoute.post("/delete", verifyToken, requireContent, async (req, res) => {
  await Gallery.findByIdAndDelete(req.body?.id);
  await touch("gallery");
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, message: "Image removed.", items });
});

export const newsletterRoute = express.Router();
newsletterRoute.post("/subscribe", checkoutRateLimiter, async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const name = String(req.body?.name || "").trim().slice(0, 80);
  if (!validator.isEmail(email)) return res.status(400).json({ error: true, message: "Enter a valid email address." });
  const existing = await Newsletter.findOne({ email });
  if (existing?.status === "subscribed") {
    return res.status(409).json({ error: true, message: "This email is already on the list." });
  }
  if (existing) {
    existing.status = "subscribed";
    existing.subscribedAt = new Date();
    existing.unsubscribedAt = undefined;
    if (name) existing.name = name;
    await existing.save();
  } else {
    await Newsletter.create({ email, name });
  }
  await touch("newsletter");
  sendTemplateEmail({
    to: email,
    subject: "You are on the ASCES Africa list",
    template: welcome,
    variables: { NAME: name || "there" },
  }).catch(() => {});
  return res.json({ error: false, message: "You are subscribed. Watch your inbox for school news." });
});
newsletterRoute.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  const subscribers = await Newsletter.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, subscribers });
});
newsletterRoute.put("/status", verifyToken, requireContent, async (req, res) => {
  const status = req.body?.status === "unsubscribed" ? "unsubscribed" : "subscribed";
  await Newsletter.findByIdAndUpdate(req.body?.subscriberId, {
    status,
    ...(status === "unsubscribed" ? { unsubscribedAt: new Date() } : { subscribedAt: new Date() }),
  });
  const subscribers = await Newsletter.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, message: "Subscriber updated.", subscribers });
});
newsletterRoute.post("/delete", verifyToken, requireContent, async (req, res) => {
  await Newsletter.findByIdAndDelete(req.body?.subscriberId);
  const subscribers = await Newsletter.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, message: "Subscriber removed.", subscribers });
});
