import express from "express";
import mongoose from "mongoose";
import { Event } from "../models/Event.js";
import verifyToken from "../middleware/verifyToken.js";
import { requirePage } from "../library/access.js";
import { portalWriteLimiter } from "../middleware/portalWriteLimiter.js";
import { galleryUpload, uploadToCloudinary, deleteFromCloudinary } from "../resources/multer.js";
import { touch } from "../library/touchStamp.js";

const router = express.Router();

const acceptFlyer = (req, res, next) => {
  galleryUpload.single("flyer")(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({ error: true, message: error.message || "The flyer could not be accepted." });
  });
};

const cleanLink = (value) => {
  let raw = String(value || "").trim().slice(0, 500);
  if (!raw) return "";
  if (raw.startsWith("/")) return raw;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
};

const readEvent = (body) => {
  const heading = String(body?.heading || "").trim().slice(0, 180);
  const description = String(body?.description || "").trim().slice(0, 1200);
  const theme = String(body?.theme || "").trim().slice(0, 180);
  const eventAt = new Date(body?.eventAt);
  const link = cleanLink(body?.link);
  const buttonLabel = String(body?.buttonLabel || "View event").trim().slice(0, 40) || "View event";
  if (heading.length < 2) return { error: "Enter the event heading." };
  if (Number.isNaN(eventAt.getTime())) return { error: "Choose the date and time of the event." };
  if (!link) return { error: "Enter the link the button should open." };
  return { value: { heading, description, theme, eventAt, link, buttonLabel, published: body?.published !== "false" && body?.published !== false } };
};

router.get("/upcoming", async (_req, res) => {
  const events = await Event.find({ published: true, eventAt: { $gte: new Date() } }).sort({ eventAt: 1 }).lean();
  return res.json(events);
});

router.get("/fetch/admin", verifyToken, requirePage("events"), async (_req, res) => {
  const events = await Event.find({}).sort({ eventAt: 1 }).lean();
  return res.json({ events });
});

router.post("/store", verifyToken, requirePage("events"), portalWriteLimiter, acceptFlyer, async (req, res) => {
  const parsed = readEvent(req.body);
  if (parsed.error) return res.status(400).json({ error: true, message: parsed.error });
  if (!req.file) return res.status(400).json({ error: true, message: "Choose a flyer image." });
  let flyer;
  try {
    const uploaded = await uploadToCloudinary(req.file.buffer, "asces-events");
    flyer = { url: uploaded.url, publicId: uploaded.public_id };
  } catch {
    return res.status(502).json({ error: true, message: "The flyer could not be stored." });
  }
  await Event.create({ ...parsed.value, flyer });
  await touch("events");
  const events = await Event.find({}).sort({ eventAt: 1 }).lean();
  return res.status(201).json({ message: "Event saved.", events });
});

router.patch("/update", verifyToken, requirePage("events"), portalWriteLimiter, acceptFlyer, async (req, res) => {
  if (!mongoose.isValidObjectId(req.body?.id)) {
    return res.status(400).json({ error: true, message: "That event was not found." });
  }
  const event = await Event.findById(req.body.id);
  if (!event) return res.status(404).json({ error: true, message: "That event was not found." });
  const parsed = readEvent(req.body);
  if (parsed.error) return res.status(400).json({ error: true, message: parsed.error });
  Object.assign(event, parsed.value);
  if (req.file) {
    try {
      const uploaded = await uploadToCloudinary(req.file.buffer, "asces-events");
      if (event.flyer?.publicId) await deleteFromCloudinary(event.flyer.publicId, "image");
      event.flyer = { url: uploaded.url, publicId: uploaded.public_id };
    } catch {
      return res.status(502).json({ error: true, message: "The flyer could not be stored." });
    }
  }
  await event.save();
  await touch("events");
  const events = await Event.find({}).sort({ eventAt: 1 }).lean();
  return res.json({ message: "Event saved.", events });
});

router.post("/delete", verifyToken, requirePage("events"), portalWriteLimiter, async (req, res) => {
  const event = await Event.findById(req.body?.id);
  if (event?.flyer?.publicId) await deleteFromCloudinary(event.flyer.publicId, "image");
  if (event) await event.deleteOne();
  await touch("events");
  const events = await Event.find({}).sort({ eventAt: 1 }).lean();
  return res.json({ message: "Event removed.", events });
});

export default router;
