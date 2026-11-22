import express from "express";
import mongoose from "mongoose";
import { Testimonial } from "../models/Testimonial.js";
import verifyToken from "../middleware/verifyToken.js";
import { requireContent } from "../library/access.js";
import { deleteFromCloudinary } from "../resources/multer.js";
import { touch } from "../library/touchStamp.js";

const router = express.Router();

const youtubeLink = (value) => {
  let raw = String(value || "").trim().slice(0, 500);
  if (!raw) return "";
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = parsed.hostname.replace(/^www\./, "");
  const idOk = /^[\w-]{11}$/;
  let id = "";
  if (host === "youtu.be") {
    id = parsed.pathname.split("/").filter(Boolean)[0] || "";
  } else if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    id = parsed.searchParams.get("v") || "";
    if (!idOk.test(id)) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live", "v"].includes(parts[0])) id = parts[1] || "";
    }
  }
  return idOk.test(id) ? parsed.toString() : null;
};

const cloudinaryPublicId = (url = "") => {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes("cloudinary.com")) return "";
    const parts = parsed.pathname.split("/").filter(Boolean);
    const uploadAt = parts.indexOf("upload");
    if (uploadAt === -1) return "";
    let rest = parts.slice(uploadAt + 1);
    if (/^v\d+$/.test(rest[0] || "")) rest = rest.slice(1);
    return rest.join("/").replace(/\.[a-z0-9]+$/i, "");
  } catch {
    return "";
  }
};

export const clearTestimonialPhotos = async () => {
  const items = await Testimonial.find({
    $or: [{ "image.publicId": { $nin: [null, ""] } }, { "image.url": { $nin: [null, ""] } }],
  });
  if (!items.length) return;
  for (const item of items) {
    const publicId = item.image?.publicId || cloudinaryPublicId(item.image?.url);
    if (publicId) await deleteFromCloudinary(publicId, "image");
    item.image = { url: "", publicId: "" };
    await item.save();
  }
  await touch("testimonial");
  console.log(`Removed ${items.length} testimonial photo${items.length === 1 ? "" : "s"}.`);
};

const listAdmin = () => Testimonial.find().sort({ sortOrder: 1, createdAt: -1 }).lean();

router.get("/fetch", async (_req, res) => {
  const items = await Testimonial.find({ status: "published" })
    .sort({ createdAt: 1, sortOrder: 1 })
    .lean();
  return res.json(items.filter((item) => youtubeLink(item.video?.url)));
});

router.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  return res.json({ error: false, items: await listAdmin() });
});

router.post("/store", verifyToken, requireContent, async (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 120);
  const role = String(req.body?.role || "").trim().slice(0, 160);
  const quote = String(req.body?.quote || "").trim().slice(0, 600);
  if (!name) return res.status(400).json({ error: true, message: "Enter the person's name." });

  const linkedVideo = youtubeLink(req.body?.videoUrl);
  if (!linkedVideo) {
    return res.status(400).json({
      error: true,
      message: "Paste a YouTube link. Watch, Shorts, and youtu.be links all work.",
    });
  }

  const status = req.body?.status === "published" ? "published" : "draft";
  await Testimonial.create({
    name,
    role,
    quote,
    image: { url: "", publicId: "" },
    video: { url: linkedVideo, publicId: "" },
    status,
  });
  await touch("testimonial");
  return res.status(201).json({ error: false, message: "Testimonial saved.", items: await listAdmin() });
});

router.put("/update", verifyToken, requireContent, async (req, res) => {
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

  const linkedVideo = youtubeLink(req.body?.videoUrl);
  if (!linkedVideo) {
    return res.status(400).json({
      error: true,
      message: "Paste a YouTube link. Watch, Shorts, and youtu.be links all work.",
    });
  }
  if (item.image?.publicId) await deleteFromCloudinary(item.image.publicId, "image");
  if (item.video?.publicId) await deleteFromCloudinary(item.video.publicId, "video");
  item.image = { url: "", publicId: "" };
  item.video = { url: linkedVideo, publicId: "" };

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
