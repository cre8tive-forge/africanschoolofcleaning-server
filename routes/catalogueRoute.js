import express from "express";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";

const router = express.Router();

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
