import express from "express";
import verifyToken from "../middleware/verifyToken.js";
import { portalWriteLimiter } from "../middleware/portalWriteLimiter.js";
import { requirePage } from "../library/access.js";
import { Course } from "../models/Course.js";
import { Cohort } from "../models/Cohort.js";
import { Assessment } from "../models/Assessment.js";
import { Exam } from "../models/Exam.js";
import { AssessmentSubmission } from "../models/AssessmentSubmission.js";
import { slugify } from "../utils/slug.js";
import { touch } from "../library/touchStamp.js";

const router = express.Router();
router.use(verifyToken);


const schools = [
  ["School of Professional Cleaning", "professional-cleaning"],
  ["School of Cleaning Business", "cleaning-business"],
  ["School of Environmental Sustainability", "environmental-sustainability"],
  ["School of Professional Staff Development", "professional-staff-development"],
];

const schoolBySlug = (slug) => schools.find((item) => item[1] === slug);

const courseFields = (body, existing) => {
  const schoolSlug = String(body.schoolSlug || existing?.schoolSlug || "").trim();
  const school = schoolBySlug(schoolSlug);
  if (!school) {
    const error = new Error("Choose one of the four ASCES schools.");
    error.statusCode = 400;
    throw error;
  }
  const title = String(body.title || existing?.title || "").trim().slice(0, 180);
  if (title.length < 3) {
    const error = new Error("A course title is required.");
    error.statusCode = 400;
    throw error;
  }
  const onlinePrice = Number(body.onlinePrice ?? body.price ?? existing?.onlinePrice ?? existing?.price);
  const physicalPrice = Number(body.physicalPrice ?? existing?.physicalPrice ?? 0);
  if (!Number.isFinite(onlinePrice) || onlinePrice < 0 || !Number.isFinite(physicalPrice) || physicalPrice < 0) {
    const error = new Error("Enter a valid online and physical price in naira.");
    error.statusCode = 400;
    throw error;
  }
  return {
    title,
    slug: slugify(body.slug || title),
    school: school[0],
    schoolSlug: school[1],
    shortDescription: String(body.shortDescription || "").trim().slice(0, 500),
    description: String(body.description || "").trim().slice(0, 8000),
    price: onlinePrice,
    onlinePrice,
    physicalPrice,
    certificationTitle: String(body.certificationTitle || existing?.certificationTitle || "").trim().slice(0, 180),
    currency: "NGN",
    priceConfirmed: true,
    published: body.published === true || body.published === "true",
    enrollmentOpen: body.enrollmentOpen !== false && body.enrollmentOpen !== "false",
    level: String(body.level || existing?.level || "Foundation").slice(0, 80),
    duration: String(body.duration || existing?.duration || "One cohort").slice(0, 80),
    iconKey: String(body.iconKey || existing?.iconKey || "book").slice(0, 40),
  };
};

router.get("/courses", requirePage("courses"), async (_req, res) => {
  const courses = await Course.find({}).sort({ schoolSlug: 1, sortOrder: 1, title: 1 });
  return res.json({ courses });
});

router.post("/courses", requirePage("courses"), portalWriteLimiter, async (req, res) => {
  try {
    const fields = courseFields(req.body);
    const course = await Course.create({
      ...fields,
      sortOrder: Number(req.body.sortOrder) || 100,
      modules: [],
      createdBy: req.admin._id,
    });
    await touch("catalogue");
    return res.status(201).json({ message: "Course created.", course });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: true, message: "A course with this name already exists." });
    }
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The course could not be created.",
    });
  }
});

router.patch("/courses/:id", requirePage("courses"), portalWriteLimiter, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ error: true, message: "Course not found." });
    Object.assign(course, courseFields(req.body, course));
    await course.save();
    await touch("catalogue");
    return res.json({ message: "Course updated.", course });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: true, message: "A course with this name already exists." });
    }
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The course could not be updated.",
    });
  }
});

router.post("/courses/:id/modules", requirePage("courses"), portalWriteLimiter, async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) return res.status(404).json({ error: true, message: "Course not found." });
  const title = String(req.body?.title || "").trim().slice(0, 180);
  if (title.length < 2) {
    return res.status(400).json({ error: true, message: "A module title is required." });
  }
  course.modules.push({
    title,
    description: String(req.body?.description || "").trim().slice(0, 2000),
    sortOrder: course.modules.length + 1,
    lessons: [],
  });
  await course.save();
  await touch("catalogue");
  return res.status(201).json({ message: "Module added.", course });
});

router.get("/submissions", requirePage("grades"), async (_req, res) => {
  const rows = await AssessmentSubmission.find({})
    .populate("userId", "firstName lastName email studentId")
    .populate({
      path: "assessmentId",
      select: "title maxScore",
      populate: { path: "courseId", select: "title" },
    })
    .sort({ submittedAt: -1 })
    .limit(100);

  return res.json({
    submissions: rows.map((row) => ({
      id: row._id,
      student: row.userId
        ? `${row.userId.firstName} ${row.userId.lastName}`
        : "Student",
      email: row.userId?.email || "",
      course: row.assessmentId?.courseId?.title || "",
      assessment: row.assessmentId?.title || "",
      maxScore: row.assessmentId?.maxScore || 100,
      response: row.response,
      score: row.score,
      feedback: row.feedback,
      submittedAt: row.submittedAt,
    })),
  });
});

router.post("/submissions/:id/grade", requirePage("grades"), portalWriteLimiter, async (req, res) => {
  const submission = await AssessmentSubmission.findById(req.params.id);
  if (!submission) {
    return res.status(404).json({ error: true, message: "Submission not found." });
  }
  const score = Number(req.body?.score);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return res.status(400).json({ error: true, message: "Enter a score from 0 to 100." });
  }
  submission.score = score;
  submission.feedback = String(req.body?.feedback || "").trim().slice(0, 2000);
  submission.gradedAt = new Date();
  await submission.save();
  return res.json({ message: "Assessment graded.", score: submission.score });
});

router.post("/modules/:moduleId/lessons", requirePage("courses"), portalWriteLimiter, async (req, res) => {
  const course = await Course.findOne({ "modules._id": req.params.moduleId });
  if (!course) return res.status(404).json({ error: true, message: "Module not found." });
  const module = course.modules.id(req.params.moduleId);
  const title = String(req.body?.title || "").trim().slice(0, 180);
  if (title.length < 2) {
    return res.status(400).json({ error: true, message: "A lesson title is required." });
  }
  module.lessons.push({
    title,
    content: String(req.body?.content || "").trim().slice(0, 8000),
    sortOrder: module.lessons.length + 1,
    published: true,
    isPreview: false,
  });
  await course.save();
  await touch("catalogue");
  return res.status(201).json({ message: "Lesson added.", course });
});

const cleanText = (value, max) => String(value || "").trim().slice(0, max);

const loadCourseCohort = async (courseId, cohortId) => {
  const [course, cohort] = await Promise.all([
    Course.findById(courseId),
    Cohort.findById(cohortId),
  ]);
  if (!course || !cohort) {
    const error = new Error("Choose a course and a cohort.");
    error.statusCode = 400;
    throw error;
  }
  if (cohort.schoolSlug !== course.schoolSlug) {
    const error = new Error("That cohort does not belong to this course's school.");
    error.statusCode = 400;
    throw error;
  }
  return { course, cohort };
};

router.get("/assessments", requirePage("assessments"), async (_req, res) => {
  const [assessments, exams, courses, cohorts] = await Promise.all([
    Assessment.find({}).populate("courseId", "title").populate("cohortId", "name").sort({ createdAt: -1 }),
    Exam.find({}).populate("courseId", "title").populate("cohortId", "name").sort({ createdAt: -1 }),
    Course.find({}).select("title schoolSlug").sort({ title: 1 }),
    Cohort.find({}).select("name schoolSlug status").sort({ startsAt: 1 }),
  ]);
  return res.json({ assessments, exams, courses, cohorts });
});

router.post("/assessments", requirePage("assessments"), portalWriteLimiter, async (req, res) => {
  try {
    await loadCourseCohort(req.body?.courseId, req.body?.cohortId);
    const title = cleanText(req.body?.title, 180);
    const instructions = cleanText(req.body?.instructions, 5000);
    const dueAt = new Date(req.body?.dueAt);
    if (title.length < 3 || instructions.length < 10 || Number.isNaN(dueAt.getTime())) {
      return res.status(400).json({
        error: true,
        message: "Add a title, instructions and a due date.",
      });
    }
    const assessment = await Assessment.create({
      courseId: req.body.courseId,
      cohortId: req.body.cohortId,
      title,
      instructions,
      dueAt,
      maxScore: 100,
      status: req.body?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      createdBy: req.admin._id,
    });
    return res.status(201).json({ message: "Assessment saved.", assessment });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The assessment could not be saved.",
    });
  }
});

router.patch("/assessments/:id", requirePage("assessments"), portalWriteLimiter, async (req, res) => {
  const assessment = await Assessment.findById(req.params.id);
  if (!assessment) return res.status(404).json({ error: true, message: "Assessment not found." });
  if (req.body?.title) assessment.title = cleanText(req.body.title, 180);
  if (req.body?.instructions) assessment.instructions = cleanText(req.body.instructions, 5000);
  if (req.body?.dueAt) {
    const dueAt = new Date(req.body.dueAt);
    if (Number.isNaN(dueAt.getTime())) {
      return res.status(400).json({ error: true, message: "Enter a valid due date." });
    }
    assessment.dueAt = dueAt;
  }
  if (["DRAFT", "PUBLISHED", "CLOSED"].includes(req.body?.status)) {
    assessment.status = req.body.status;
    assessment.createdBy = assessment.createdBy || req.admin._id;
  }
  await assessment.save();
  return res.json({ message: "Assessment updated.", assessment });
});

router.post("/exams", requirePage("assessments"), portalWriteLimiter, async (req, res) => {
  try {
    await loadCourseCohort(req.body?.courseId, req.body?.cohortId);
    const title = cleanText(req.body?.title, 180);
    const opensAt = new Date(req.body?.opensAt);
    const closesAt = new Date(req.body?.closesAt);
    const questions = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 40) : [];
    const prepared = questions
      .map((question) => ({
        prompt: cleanText(question?.prompt, 1000),
        options: (Array.isArray(question?.options) ? question.options : [])
          .map((option) => cleanText(option, 300))
          .filter(Boolean)
          .slice(0, 6),
        correctIndex: Number(question?.correctIndex),
      }))
      .filter(
        (question) =>
          question.prompt &&
          question.options.length >= 2 &&
          question.correctIndex >= 0 &&
          question.correctIndex < question.options.length,
      );
    if (title.length < 3 || Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime()) || closesAt <= opensAt) {
      return res.status(400).json({
        error: true,
        message: "Add a title and an exam window that ends after it opens.",
      });
    }
    if (!prepared.length) {
      return res.status(400).json({
        error: true,
        message: "Add at least one question with two options and a correct answer.",
      });
    }
    const exam = await Exam.create({
      courseId: req.body.courseId,
      cohortId: req.body.cohortId,
      title,
      instructions: cleanText(req.body?.instructions, 3000),
      opensAt,
      closesAt,
      durationMinutes: Math.min(240, Math.max(10, Number(req.body?.durationMinutes) || 60)),
      questions: prepared,
      status: req.body?.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      createdBy: req.admin._id,
    });
    return res.status(201).json({ message: "Exam saved.", exam });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode ? error.message : "The exam could not be saved.",
    });
  }
});

router.patch("/exams/:id", requirePage("assessments"), portalWriteLimiter, async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) return res.status(404).json({ error: true, message: "Exam not found." });
  if (["DRAFT", "PUBLISHED", "CLOSED"].includes(req.body?.status)) {
    if (req.body.status === "PUBLISHED" && !exam.questions.length) {
      return res.status(400).json({ error: true, message: "Add questions before publishing this exam." });
    }
    exam.status = req.body.status;
    exam.createdBy = exam.createdBy || req.admin._id;
  }
  await exam.save();
  return res.json({ message: "Exam updated.", exam });
});

export default router;
