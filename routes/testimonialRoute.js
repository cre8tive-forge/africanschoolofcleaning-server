import express from "express";
import mongoose from "mongoose";
import { Testimonial } from "../models/Testimonial.js";
import verifyToken from "../middleware/verifyToken.js";
import { requireContent } from "../library/access.js";
import { galleryUpload, uploadToCloudinary, deleteFromCloudinary } from "../resources/multer.js";
import { touch } from "../library/touchStamp.js";

const router = express.Router();

const mediaUpload = (req, res, next) => {
  galleryUpload.fields([{ name: "image", maxCount: 1 }])(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({
      error: true,
      message: error.message || "The testimonial photo could not be accepted.",
    });
  });
};

const videoLink = (value) => {
  let raw = String(value || "").trim().slice(0, 500);
  if (!raw) return "";
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
};

const replaceVideo = async (item, url) => {
  if ((item.video?.url || "") === url) return;
  if (item.video?.publicId) await deleteFromCloudinary(item.video.publicId, "video");
  item.video = { url, publicId: "" };
};

const listAdmin = () => Testimonial.find().sort({ sortOrder: 1, createdAt: -1 }).lean();

router.get("/fetch", async (_req, res) => {
  const items = await Testimonial.find({ status: "published" })
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();
  return res.json(items);
});

router.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  return res.json({ error: false, items: await listAdmin() });
});

router.post("/store", verifyToken, requireContent, mediaUpload, async (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 120);
  const role = String(req.body?.role || "").trim().slice(0, 160);
  const quote = String(req.body?.quote || "").trim().slice(0, 600);
  if (!name) return res.status(400).json({ error: true, message: "Enter the person's name." });

  const imageFile = req.files?.image?.[0];
  if (!imageFile) return res.status(400).json({ error: true, message: "Choose a photo." });

  const linkedVideo = videoLink(req.body?.videoUrl);
  if (linkedVideo === null) {
    return res.status(400).json({
      error: true,
      message: "Paste a full video link, such as a YouTube URL.",
    });
  }

  let image;
  try {
    const uploadedImage = await uploadToCloudinary(imageFile.buffer, "asces-testimonials");
    image = { url: uploadedImage.url, publicId: uploadedImage.public_id };
  } catch {
    return res.status(502).json({ error: true, message: "The testimonial photo could not be stored." });
  }

  const video = { url: linkedVideo, publicId: "" };

  const status = req.body?.status === "published" ? "published" : "draft";
  await Testimonial.create({ name, role, quote, image, video, status });
  await touch("testimonial");
  return res.status(201).json({ error: false, message: "Testimonial saved.", items: await listAdmin() });
});

router.put("/update", verifyToken, requireContent, mediaUpload, async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.body?.id)) {
    return res.status(400).json({ error: true, message: "That testimonial could not be found." });
  }
  const item = await Testimonial.findById(req.body.id);
  if (!item) return res.status(404).json({ error: true, message: "That testimonial could not be found." });

  const name = String(req.body?.name || "").trim().slice(0, 120);
  if (!name) return res.status(400).json({ error: true, message: "Enter the person's name." });
  item.name = name;
  item.role = String(req.body?.role || "").trim().slice(0, 160);
  item.quote = String(req.body?.quote || "").trim().slice(0, 600);
  item.status = req.body?.status === "published" ? "published" : "draft";

  const linkedVideo = videoLink(req.body?.videoUrl);
  if (linkedVideo === null) {
    return res.status(400).json({
      error: true,
      message: "Paste a full video link, such as a YouTube URL.",
    });
  }

  try {
    const imageFile = req.files?.image?.[0];
    if (imageFile) {
      if (item.image?.publicId) await deleteFromCloudinary(item.image.publicId, "image");
      const uploaded = await uploadToCloudinary(imageFile.buffer, "asces-testimonials");
      item.image = { url: uploaded.url, publicId: uploaded.public_id };
    }
    await replaceVideo(item, linkedVideo);
  } catch {
    return res.status(502).json({ error: true, message: "The testimonial photo could not be stored." });
  }

  await item.save();
  await touch("testimonial");
  return res.json({ error: false, message: "Testimonial updated.", items: await listAdmin() });
});

router.post("/delete", verifyToken, requireContent, async (req, res) => {
  const item = await Testimonial.findById(req.body?.id);
  if (item?.image?.publicId) await deleteFromCloudinary(item.image.publicId, "image");
  if (item?.video?.publicId) await deleteFromCloudinary(item.video.publicId, "video");
  if (item) await item.deleteOne();
  await touch("testimonial");
  return res.json({ error: false, message: "Testimonial removed.", items: await listAdmin() });
});

export default router;
