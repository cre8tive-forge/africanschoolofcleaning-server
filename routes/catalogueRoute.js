import express from "express";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { School } from "../models/School.js";
import { FreeLesson } from "../models/FreeLesson.js";
import { FreeLead } from "../models/FreeLead.js";
import { isAfricanPlace } from "../data/africanCountries.js";

const router = express.Router();

router.get("/schools", async (_req, res, next) => {
  try {
    const schools = await School.find({ published: true }).sort({ sortOrder: 1, title: 1 });
    return res.json({ schools });
  } catch (error) {
    return next(error);
  }
});

router.post("/free-access", async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 160);
    const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 180);
    const whatsapp = String(req.body?.whatsapp || "").trim().slice(0, 40);
    const country = String(req.body?.country || "").trim().slice(0, 80);
    const location = String(req.body?.location || "").trim().slice(0, 160);
    const businessName = String(req.body?.businessName || "").trim().slice(0, 180);
    if (name.length < 2 || !email.includes("@") || whatsapp.length < 6 || !isAfricanPlace(country, location) || businessName.length < 2) {
      return res.status(400).json({ error: true, message: "Enter your name, email, WhatsApp number, country, state, and business name." });
    }
    await FreeLead.create({ name, email, whatsapp, country, location, businessName });
    return res.status(201).json({ error: false, message: "Your details have been saved." });
  } catch (error) {
    return next(error);
  }
});

router.get("/free-lessons", async (_req, res, next) => {
  try {
    const lessons = await FreeLesson.find({ published: true }).sort({ sortOrder: 1, createdAt: 1 });
    return res.json({ lessons });
  } catch (error) {
    return next(error);
  }
});

router.get("/courses", async (_req, res, next) => {
  try {
    const courses = await Course.find({ published: true }).sort({
      sortOrder: 1,
      title: 1,
    });
    return res.json({ courses });
  } catch (error) {
    return next(error);
  }
});

router.get("/packages", async (_req, res, next) => {
  try {
    const packages = await Package.find({ published: true }).sort({
      sortOrder: 1,
      title: 1,
    });
    return res.json({ packages });
  } catch (error) {
    return next(error);
  }
});

router.get("/cohorts", async (_req, res, next) => {
  try {
    const cohorts = await Cohort.find({ status: "PUBLISHED" }).sort({
      registrationOpensAt: 1,
    });
    return res.json({ cohorts });
  } catch (error) {
    return next(error);
  }
});

router.get("/offers/:slug", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").toLowerCase();
    const [course, pack, cohorts] = await Promise.all([
      Course.findOne({ slug, published: true }),
      Package.findOne({ slug, published: true }),
      Cohort.find({ status: "PUBLISHED" }).sort({ registrationOpensAt: 1 }),
    ]);

    if (!course && !pack) {
      return res.status(404).json({
        error: true,
        message: "That course is not available.",
      });
    }

    const schoolSlug = course?.schoolSlug || pack.schoolSlug;
    const relatedCohorts = cohorts.filter((cohort) => cohort.schoolSlug === schoolSlug);
    const schoolPackages = await Package.find({
      schoolSlug,
      published: true,
      enrollmentOpen: true,
    });

    return res.json({
      course,
      package: pack,
      cohorts: relatedCohorts,
      packages: schoolPackages,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
