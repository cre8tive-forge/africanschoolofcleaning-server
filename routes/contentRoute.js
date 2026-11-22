import express from "express";
import mongoose from "mongoose";
import validator from "validator";
import { Faq } from "../models/Faq.js";
import Gallery from "../models/Gallery.js";
import { Course } from "../models/Course.js";
import { Newsletter } from "../models/Newsletter.js";
import { Timestamp } from "../models/Timestamp.js";
import { touch } from "../library/touchStamp.js";
import verifyToken from "../middleware/verifyToken.js";
import { requireContent } from "../library/access.js";
import { uploadToCloudinary, deleteFromCloudinary, galleryUpload } from "../resources/multer.js";
import { checkoutRateLimiter } from "../middleware/checkoutRateLimiter.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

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

const SCHOOL_SLUGS = new Set([
  "professional-cleaning",
  "cleaning-business",
  "professional-staff-development",
  "environmental-sustainability",
]);

const placementFrom = async (body) => {
  const schoolSlug = String(body?.schoolSlug || "").trim().toLowerCase().slice(0, 80);
  const courseSlug = String(body?.courseSlug || "").trim().toLowerCase().slice(0, 80);
  if (schoolSlug && !SCHOOL_SLUGS.has(schoolSlug)) {
    return { error: "Choose one of the four schools." };
  }
  if (!courseSlug) return { schoolSlug, courseSlug: "" };
  const course = await Course.findOne({ slug: courseSlug }).select("schoolSlug");
  if (!course) return { error: "That course was not found." };
  if (schoolSlug && course.schoolSlug !== schoolSlug) {
    return { error: "That course is not in the selected school." };
  }
  return { schoolSlug: course.schoolSlug, courseSlug };
};

export const galleryRoute = express.Router();
galleryRoute.get("/placement", verifyToken, requireContent, async (_req, res) => {
  const courses = await Course.find({})
    .sort({ schoolSlug: 1, sortOrder: 1, title: 1 })
    .select("title slug schoolSlug")
    .lean();
  return res.json({ error: false, courses });
});
galleryRoute.get("/fetch", async (_req, res) => {
  const items = await Gallery.find({ isPublished: true }).sort({ sortOrder: 1, createdAt: -1 }).lean();
  return res.json(items);
});
galleryRoute.get("/fetch/admin", verifyToken, requireContent, async (_req, res) => {
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, items });
});
const acceptGalleryFiles = (req, res, next) => {
  galleryUpload.array("files", 100)(req, res, (error) => {
    if (!error) return next();
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    return res.status(400).json({
      error: true,
      message: tooLarge
        ? "Each video must be under 80 MB, and each image under 8 MB."
        : error.message || "Those files could not be accepted.",
    });
  });
};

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

galleryRoute.post("/store", verifyToken, requireContent, acceptGalleryFiles, async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const sharedTitle = String(req.body?.title || "").trim().slice(0, 160);
  const category = String(req.body?.category || "Campus").trim().slice(0, 80) || "Campus";
  const description = String(req.body?.description || "").trim().slice(0, 500);
  const isPublished = req.body?.isPublished !== "false";
  const mediaType = req.body?.mediaType === "video" ? "video" : "image";
  const placement = await placementFrom(req.body);
  if (placement.error) return res.status(400).json({ error: true, message: placement.error });

  if (mediaType === "video") {
    const linked = youtubeLink(req.body?.videoUrl);
    if (linked === null || !linked) {
      return res.status(400).json({
        error: true,
        message: "Paste a YouTube link. Watch, Shorts, and youtu.be links all work.",
      });
    }
    const title = sharedTitle || "Gallery video";
    await Gallery.create({
      title,
      description,
      category,
      schoolSlug: placement.schoolSlug,
      courseSlug: placement.courseSlug,
      mediaType: "video",
      image: { url: linked, publicId: "", alt: title || category },
      isPublished,
    });
    await touch("gallery");
    const items = await Gallery.find().sort({ createdAt: -1 }).lean();
    return res.status(201).json({ error: false, message: "Video added to the gallery.", items });
  }

  if (!files.length) return res.status(400).json({ error: true, message: "Choose at least one image." });
  let saved = 0;
  let failed = 0;

  for (const file of files) {
    const isVideo = String(file.mimetype || "").startsWith("video/");
    if (isVideo) {
      failed += 1;
      continue;
    }
    if (file.size > 8 * 1024 * 1024) {
      failed += 1;
      continue;
    }
    const fallbackTitle = String(file.originalname || "")
      .replace(/\.[^.]+$/, "")
      .trim()
      .slice(0, 160);
    try {
      const uploaded = await uploadToCloudinary(file.buffer, "asces-gallery", 3, {
        resourceType: "image",
      });
      const title = sharedTitle || fallbackTitle;
      await Gallery.create({
        title,
        description,
        category,
        schoolSlug: placement.schoolSlug,
        courseSlug: placement.courseSlug,
        mediaType: "image",
        image: { url: uploaded.url, publicId: uploaded.public_id, alt: title || category },
        isPublished,
      });
      saved += 1;
    } catch {
      failed += 1;
    }
  }

  if (!saved) {
    return res.status(502).json({
      error: true,
      message: "The files could not be stored. Check the media service and try again.",
    });
  }

  await touch("gallery");
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  const message = failed
    ? `${saved} item${saved === 1 ? "" : "s"} added. ${failed} could not be stored.`
    : saved === 1
      ? "1 item added to the gallery."
      : `${saved} items added to the gallery.`;
  return res.status(201).json({ error: false, message, items });
});
galleryRoute.get("/item/:id", verifyToken, requireContent, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: true, message: "That gallery item was not found." });
  }
  const item = await Gallery.findById(req.params.id).lean();
  if (!item) return res.status(404).json({ error: true, message: "That gallery item was not found." });
  return res.json({ error: false, item });
});

galleryRoute.patch("/update", verifyToken, requireContent, async (req, res) => {
  if (!mongoose.isValidObjectId(req.body?.id)) {
    return res.status(400).json({ error: true, message: "That gallery item was not found." });
  }
  const item = await Gallery.findById(req.body.id);
  if (!item) return res.status(404).json({ error: true, message: "That gallery item was not found." });
  const placement = await placementFrom(req.body);
  if (placement.error) return res.status(400).json({ error: true, message: placement.error });
  const title = String(req.body?.title || "").trim().slice(0, 160);
  const category = String(req.body?.category || "").trim().slice(0, 80);
  if (!category) return res.status(400).json({ error: true, message: "Enter a category." });
  item.title = title;
  item.category = category;
  item.description = String(req.body?.description || "").trim().slice(0, 500);
  item.schoolSlug = placement.schoolSlug;
  item.courseSlug = placement.courseSlug;
  if (typeof req.body?.isPublished === "boolean") item.isPublished = req.body.isPublished;
  if (item.image) item.image.alt = title || category;
  await item.save();
  await touch("gallery");
  return res.json({ error: false, message: "Gallery item saved.", item });
});

galleryRoute.post("/delete", verifyToken, requireContent, async (req, res) => {
  const item = await Gallery.findById(req.body?.id);
  if (item?.image?.publicId) {
    await deleteFromCloudinary(item.image.publicId, item.mediaType);
  }
  if (item) await item.deleteOne();
  await touch("gallery");
  const items = await Gallery.find().sort({ createdAt: -1 }).lean();
  return res.json({ error: false, message: "Item removed.", items });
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
