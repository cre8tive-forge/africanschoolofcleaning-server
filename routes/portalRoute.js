import express from "express";
import crypto from "node:crypto";
import verifyToken from "../middleware/verifyToken.js";
import { portalWriteLimiter } from "../middleware/portalWriteLimiter.js";
import { User } from "../models/User.js";
import { Enrollment } from "../models/Enrollment.js";
import { Cohort } from "../models/Cohort.js";
import { Course } from "../models/Course.js";
import { ClassSession } from "../models/ClassSession.js";
import { Assessment } from "../models/Assessment.js";
import { AssessmentSubmission } from "../models/AssessmentSubmission.js";
import { Exam } from "../models/Exam.js";
import { ExamAttempt } from "../models/ExamAttempt.js";
import { Certificate } from "../models/Certificate.js";
import { SupportTicket } from "../models/SupportTicket.js";
import { CohortMessage } from "../models/CohortMessage.js";
import { Faq } from "../models/Faq.js";
import { isAfricanPlace } from "../data/africanCountries.js";
import {
  ATTENDANCE_THRESHOLD,
  attendancePercent,
  overallScore,
  publicQuestions,
  scoreExam,
} from "../library/academic.js";

const router = express.Router();
router.use(verifyToken);

const clean = (value, max) => String(value || "").trim().slice(0, max);

const loadStudent = async (req, res, next) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }
  if (user.mustChangePassword || user.profileCompleted === false) {
    return res.status(403).json({
      error: true,
      code: "SETUP_REQUIRED",
      message: "Finish your password and profile before opening the portal.",
    });
  }
  req.student = user;
  return next();
};

const enrollmentsFor = (userId) =>
  Enrollment.find({ userId, status: "ACTIVE" }).populate("courseId").populate("cohortId");

const sameId = (left, right) => String(left?._id || left) === String(right?._id || right);

const ownsCourse = (rows, courseId, cohortId) =>
  rows.some((row) => sameId(row.courseId, courseId) && sameId(row.cohortId, cohortId));

const ownsSession = (rows, session) =>
  rows.some(
    (row) =>
      sameId(row.courseId, session.courseId) &&
      sameId(row.cohortId, session.cohortId) &&
      row.learningMode === session.mode,
  );

router.patch("/profile", async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user) return res.status(401).json({ error: true, message: "Please sign in to continue." });

  const address = clean(req.body?.address, 240);
  const city = clean(req.body?.city, 80);
  const country = clean(req.body?.country, 80);
  const occupation = clean(req.body?.occupation, 120);
  const gender = clean(req.body?.gender, 40);
  const dateOfBirth = req.body?.dateOfBirth ? new Date(req.body.dateOfBirth) : null;
  const referralSource = clean(req.body?.referralSource, 80);
  const avatarUrl = String(req.body?.avatarUrl || "");
  const heardAbout = [
    "Google",
    "Instagram",
    "Facebook",
    "WhatsApp",
    "Friend or family",
    "School visit",
    "Radio",
    "Other",
  ];

  if (!address || !isAfricanPlace(country, city)) {
    return res.status(400).json({
      error: true,
      message: "Add your address, then select your country and a state in that country.",
    });
  }

  if (!dateOfBirth || Number.isNaN(dateOfBirth.getTime())) {
    return res.status(400).json({ error: true, message: "Enter a valid date of birth." });
  }

  if (!["Female", "Male", "Prefer not to say"].includes(gender)) {
    return res.status(400).json({ error: true, message: "Select a gender." });
  }

  if (!heardAbout.includes(referralSource)) {
    return res.status(400).json({ error: true, message: "Tell us how you heard about ASCES." });
  }

  if (req.body?.termsAccepted !== true) {
    return res.status(400).json({ error: true, message: "Accept the terms and conditions to continue." });
  }

  if (!avatarUrl.startsWith("data:image/jpeg;base64,") || avatarUrl.length > 80000) {
    return res.status(400).json({ error: true, message: "Upload a passport photograph before you continue." });
  }

  user.address = address;
  user.city = city;
  user.country = country;
  user.occupation = occupation;
  user.gender = gender;
  user.dateOfBirth = dateOfBirth;
  user.referralSource = referralSource;
  user.avatarUrl = avatarUrl;
  user.termsAcceptedAt = new Date();
  user.profileCompleted = true;
  await user.save();

  return res.json({
    error: false,
    message: "Your profile has been saved.",
    user: {
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      mustChangePassword: user.mustChangePassword,
      whatsapp: user.whatsapp,
      location: user.location,
      address: user.address,
      city: user.city,
      country: user.country,
      occupation: user.occupation,
      gender: user.gender,
      dateOfBirth: user.dateOfBirth,
      referralSource: user.referralSource,
      avatarUrl: user.avatarUrl,
      profileCompleted: true,
    },
  });
});

router.use(loadStudent);

router.get("/enrollments", async (req, res) => {
  const rows = await Enrollment.find({ userId: req.student._id, status: "ACTIVE" })
    .populate("courseId", "title slug school shortDescription")
    .populate("cohortId", "name slug startsAt endsAt intake year")
    .sort({ enrolledAt: -1 });

  return res.json({
    enrollments: rows.map((row) => ({
      id: row._id,
      learningMode: row.learningMode,
      progress: row.progress,
      enrolledAt: row.enrolledAt,
      course: row.courseId,
      cohort: row.cohortId,
    })),
  });
});

router.get("/timetable", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const cohortIds = [...new Set(rows.map((row) => String(row.cohortId._id)))];
  const cohorts = await Cohort.find({ _id: { $in: cohortIds } });
  const sessions = await ClassSession.find({
    cohortId: { $in: cohortIds },
    courseId: { $in: rows.map((row) => row.courseId._id) },
    status: { $ne: "CANCELLED" },
  })
    .populate("courseId", "title slug")
    .sort({ startsAt: 1 });

  return res.json({
    activities: cohorts.flatMap((cohort) =>
      (cohort.timetable || []).map((item) => ({
        cohort: cohort.name,
        title: item.title,
        explanation: item.explanation,
        startsAt: item.startsAt,
        kind: "CALENDAR",
      })),
    ),
    classes: sessions
      .filter((session) => ownsSession(rows, session))
      .map((session) => ({
      id: session._id,
      title: session.title,
      course: session.courseId?.title,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      mode: session.mode,
      location: session.location,
      kind: "CLASS",
    })),
  });
});

router.get("/live", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const now = Date.now();
  const sessions = await ClassSession.find({
    status: "SCHEDULED",
    courseId: { $in: rows.map((row) => row.courseId._id) },
    cohortId: { $in: rows.map((row) => row.cohortId._id) },
  })
    .populate("courseId", "title")
    .populate("cohortId", "name")
    .sort({ startsAt: 1 });

  return res.json({
    classes: sessions
      .filter((session) => ownsSession(rows, session))
      .map((session) => {
        const opens = new Date(session.startsAt).getTime();
        const closes = new Date(session.endsAt).getTime();
        const openNow = now >= opens && now <= closes;
        const canJoin = session.mode === "ONLINE" && openNow;
        const canCheckIn = session.mode === "PHYSICAL" && openNow;
        return {
          id: session._id,
          title: session.title,
          course: session.courseId.title,
          cohort: session.cohortId.name,
          startsAt: session.startsAt,
          endsAt: session.endsAt,
          mode: session.mode,
          location: session.location,
          canJoin,
          canCheckIn,
        };
      }),
  });
});

router.get("/attendance", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const sessions = await ClassSession.find({
    courseId: { $in: rows.map((row) => row.courseId._id) },
    cohortId: { $in: rows.map((row) => row.cohortId._id) },
  })
    .populate("courseId", "title")
    .sort({ startsAt: 1 });

  const mine = sessions.filter((session) => ownsSession(rows, session));
  const now = Date.now();

  return res.json({
    percent: attendancePercent(mine, req.student._id),
    threshold: ATTENDANCE_THRESHOLD * 100,
    sessions: mine.map((session) => {
      const mark = session.attendance.find((row) => String(row.userId) === String(req.student._id));
      const open =
        now >= new Date(session.startsAt).getTime() &&
        now <= new Date(session.endsAt).getTime() + 20 * 60 * 1000;
      return {
        id: session._id,
        title: session.title,
        course: session.courseId.title,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        mode: session.mode,
        status: mark?.status || "UNMARKED",
        canCheckIn: session.mode === "PHYSICAL" && open && !mark,
        recordedBy: mark ? (mark.note?.includes("join") ? "JOIN" : "STAFF") : "",
      };
    }),
  });
});

router.post("/attendance/:sessionId", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const session = await ClassSession.findById(req.params.sessionId);
  if (!session || !ownsSession(rows, session)) {
    return res.status(404).json({ error: true, message: "That class is not on your timetable." });
  }
  if (session.mode !== "PHYSICAL") {
    return res.status(403).json({
      error: true,
      message: "Online attendance is recorded when you join the class.",
    });
  }

  const now = Date.now();
  const open =
    now >= new Date(session.startsAt).getTime() &&
    now <= new Date(session.endsAt).getTime() + 20 * 60 * 1000;
  if (!open) {
    return res.status(403).json({
      error: true,
      message: "Attendance for this class is not open.",
    });
  }

  const already = session.attendance.some((row) => String(row.userId) === String(req.student._id));
  if (already) {
    return res.json({ error: false, message: "Your attendance is already recorded." });
  }

  recordAttendance(session, req.student._id, "Recorded when the student checked in");
  await session.save();
  return res.json({ error: false, message: "Attendance recorded." });
});

const recordAttendance = (session, userId, note) => {
  const existing = session.attendance.find((row) => String(row.userId) === String(userId));
  if (existing) {
    existing.lastSeenAt = new Date();
    return false;
  }
  const now = new Date();
  session.attendance.push({
    userId,
    status: "JOINED",
    joinedAt: now,
    lastSeenAt: now,
    markedAt: now,
    markedBy: userId,
    note,
  });
  return true;
};

const maskStudentId = (value) => {
  const text = String(value || "");
  if (text.length < 4) return "****";
  return `${text.slice(0, 2)}****${text.slice(-2)}`;
};

router.post("/live/:sessionId/join", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const session = await ClassSession.findById(req.params.sessionId);
  if (!session || session.status === "CANCELLED" || !ownsSession(rows, session)) {
    return res.status(404).json({ error: true, message: "That class is not on your timetable." });
  }

  const now = Date.now();
  const opens = new Date(session.startsAt).getTime();
  const closes = new Date(session.endsAt).getTime();
  if (now < opens || now > closes) {
    return res.status(403).json({
      error: true,
      message: "This class can only be joined while it is in progress.",
    });
  }

  const firstJoin = recordAttendance(session, req.student._id, "Recorded when the student joined the class");
  await session.save();

  return res.json({
    error: false,
    message: firstJoin
      ? "You are recorded for this class."
      : "You are already recorded for this class.",
    alreadyRecorded: !firstJoin,
  });
});

const classIsOpen = (session) => {
  const now = Date.now();
  return now >= new Date(session.startsAt).getTime() && now <= new Date(session.endsAt).getTime();
};

router.get("/live/:sessionId/room", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const session = await ClassSession.findById(req.params.sessionId);
  if (!session || session.status === "CANCELLED" || !ownsSession(rows, session)) {
    return res.status(404).json({ error: true, message: "That class is not on your timetable." });
  }
  const course = await Course.findById(session.courseId).select("title modules");
  const module = session.moduleId ? course?.modules?.id?.(session.moduleId) : null;
  const people = await User.find({
    _id: { $in: session.attendance.map((row) => row.userId) },
  }).select("firstName lastName studentId");
  const byId = new Map(people.map((person) => [String(person._id), person]));
  const open = classIsOpen(session);

  return res.json({
    id: session._id,
    title: session.title,
    course: course?.title || "",
    agenda: session.agenda || "",
    module: module ? { title: module.title, description: module.description || "" } : null,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    mode: session.mode,
    location: session.location,
    open,
    joinUrl: open && session.mode === "ONLINE" ? session.joinUrl : "",
    classmates: session.attendance.map((row) => {
      const person = byId.get(String(row.userId));
      return {
        name: person ? `${person.firstName} ${person.lastName}` : "Student",
        studentId: maskStudentId(person?.studentId),
        status: row.status,
        here: row.lastSeenAt && Date.now() - new Date(row.lastSeenAt).getTime() < 90 * 1000,
      };
    }),
  });
});

router.post("/live/:sessionId/presence", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const session = await ClassSession.findById(req.params.sessionId);
  if (!session || !ownsSession(rows, session) || !classIsOpen(session)) {
    return res.status(403).json({ error: true, message: "This class is not in progress." });
  }
  const row = session.attendance.find((item) => String(item.userId) === String(req.student._id));
  if (!row) return res.status(404).json({ error: true, message: "Join the class before staying in the room." });
  const now = new Date();
  row.lastSeenAt = now;
  const stayed = row.joinedAt && now.getTime() - new Date(row.joinedAt).getTime() >= 10 * 60 * 1000;
  if (row.status === "JOINED" && stayed) row.status = "PRESENT";
  await session.save();
  return res.json({ error: false, status: row.status });
});

router.get("/assessments", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const tasks = await Assessment.find({
    status: "PUBLISHED",
    createdBy: { $ne: null },
    courseId: { $in: rows.map((row) => row.courseId._id) },
    cohortId: { $in: rows.map((row) => row.cohortId._id) },
  }).populate("courseId", "title");
  const submissions = await AssessmentSubmission.find({
    userId: req.student._id,
    assessmentId: { $in: tasks.map((task) => task._id) },
  });

  return res.json({
    assessments: tasks
      .filter((task) => ownsCourse(rows, task.courseId._id, task.cohortId))
      .map((task) => {
        const submission = submissions.find((item) => String(item.assessmentId) === String(task._id));
        return {
          id: task._id,
          title: task.title,
          course: task.courseId.title,
          instructions: task.instructions,
          dueAt: task.dueAt,
          maxScore: task.maxScore,
          response: submission?.response || "",
          score: submission?.score ?? null,
          feedback: submission?.feedback || "",
          submittedAt: submission?.submittedAt || null,
        };
      }),
  });
});

router.post("/assessments/:id/submit", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const task = await Assessment.findById(req.params.id);
  if (!task || task.status !== "PUBLISHED" || !task.createdBy || !ownsCourse(rows, task.courseId, task.cohortId)) {
    return res.status(404).json({ error: true, message: "That assessment is not available." });
  }
  if (new Date() > new Date(task.dueAt)) {
    return res.status(403).json({ error: true, message: "This assessment is closed." });
  }
  const response = clean(req.body?.response, 8000);
  if (response.length < 20) {
    return res.status(400).json({ error: true, message: "Write at least a short answer before submitting." });
  }
  await AssessmentSubmission.findOneAndUpdate(
    { assessmentId: task._id, userId: req.student._id },
    { response, submittedAt: new Date(), score: null },
    { upsert: true, new: true },
  );
  return res.json({ error: false, message: "Assessment submitted." });
});

router.get("/exams", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const exams = await Exam.find({
    status: "PUBLISHED",
    createdBy: { $ne: null },
    courseId: { $in: rows.map((row) => row.courseId._id) },
    cohortId: { $in: rows.map((row) => row.cohortId._id) },
  }).populate("courseId", "title");
  const attempts = await ExamAttempt.find({
    userId: req.student._id,
    examId: { $in: exams.map((exam) => exam._id) },
  });
  const sessions = await ClassSession.find({
    courseId: { $in: rows.map((row) => row.courseId._id) },
    cohortId: { $in: rows.map((row) => row.cohortId._id) },
  });

  return res.json({
    exams: exams
      .filter((exam) => ownsCourse(rows, exam.courseId._id, exam.cohortId))
      .map((exam) => {
        const attempt = attempts.find((item) => String(item.examId) === String(exam._id));
        const related = sessions.filter(
          (session) =>
            String(session.courseId) === String(exam.courseId._id) &&
            String(session.cohortId) === String(exam.cohortId) &&
            rows.some(
              (row) =>
                sameId(row.courseId, exam.courseId) &&
                sameId(row.cohortId, exam.cohortId) &&
                row.learningMode === session.mode,
            ),
        );
        const percent = attendancePercent(related, req.student._id);
        const now = new Date();
        const windowOpen = now >= new Date(exam.opensAt) && now <= new Date(exam.closesAt);
        return {
          id: exam._id,
          title: exam.title,
          course: exam.courseId.title,
          instructions: exam.instructions,
          opensAt: exam.opensAt,
          closesAt: exam.closesAt,
          durationMinutes: exam.durationMinutes,
          attendance: percent,
          eligible: percent != null && percent >= ATTENDANCE_THRESHOLD * 100,
          windowOpen,
          submittedAt: attempt?.submittedAt || null,
          score: attempt?.score ?? null,
          started: Boolean(attempt),
        };
      }),
  });
});

router.post("/exams/:id/start", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const exam = await Exam.findById(req.params.id);
  if (!exam || exam.status !== "PUBLISHED" || !exam.createdBy || !ownsCourse(rows, exam.courseId, exam.cohortId)) {
    return res.status(404).json({ error: true, message: "That exam is not available." });
  }
  const now = new Date();
  if (now < new Date(exam.opensAt) || now > new Date(exam.closesAt)) {
    return res.status(403).json({ error: true, message: "This exam window is closed." });
  }
  const sessions = await ClassSession.find({ courseId: exam.courseId, cohortId: exam.cohortId });
  const attendance = attendancePercent(
    sessions.filter((session) =>
      rows.some(
        (row) =>
          sameId(row.courseId, exam.courseId) &&
          sameId(row.cohortId, exam.cohortId) &&
          row.learningMode === session.mode,
      ),
    ),
    req.student._id,
  );
  if (attendance == null || attendance < ATTENDANCE_THRESHOLD * 100) {
    return res.status(403).json({
      error: true,
      message: "Your attendance is below the level required to sit this exam.",
    });
  }
  const existing = await ExamAttempt.findOne({ examId: exam._id, userId: req.student._id });
  if (existing?.submittedAt) {
    return res.status(409).json({ error: true, message: "You have already submitted this exam." });
  }
  if (!existing) {
    await ExamAttempt.create({ examId: exam._id, userId: req.student._id });
  }
  return res.json({
    exam: {
      id: exam._id,
      title: exam.title,
      durationMinutes: exam.durationMinutes,
      questions: publicQuestions(exam.questions),
    },
  });
});

router.post("/exams/:id/submit", portalWriteLimiter, async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  const attempt = await ExamAttempt.findOne({ examId: req.params.id, userId: req.student._id });
  if (!exam || !attempt) {
    return res.status(404).json({ error: true, message: "Start the exam before submitting it." });
  }
  if (attempt.submittedAt) {
    return res.status(409).json({ error: true, message: "This exam has already been submitted." });
  }
  if (new Date() > new Date(exam.closesAt)) {
    return res.status(403).json({ error: true, message: "This exam window is closed." });
  }
  const answers = Array.isArray(req.body?.answers) ? req.body.answers.slice(0, 50) : [];
  attempt.answers = answers.map((answer) => ({
    questionId: answer.questionId,
    selectedIndex: Number(answer.selectedIndex),
  }));
  attempt.score = scoreExam(exam, attempt.answers);
  attempt.submittedAt = new Date();
  await attempt.save();
  return res.json({ error: false, message: "Exam submitted.", score: attempt.score });
});

router.get("/results", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const [assessments, submissions, exams, attempts, sessions, certificates] = await Promise.all([
    Assessment.find({
      status: "PUBLISHED",
      createdBy: { $ne: null },
      courseId: { $in: rows.map((row) => row.courseId._id) },
    }),
    AssessmentSubmission.find({ userId: req.student._id }),
    Exam.find({
      status: "PUBLISHED",
      createdBy: { $ne: null },
      courseId: { $in: rows.map((row) => row.courseId._id) },
    }),
    ExamAttempt.find({ userId: req.student._id }),
    ClassSession.find({ courseId: { $in: rows.map((row) => row.courseId._id) } }),
    Certificate.find({ userId: req.student._id }),
  ]);

  const results = [];
  for (const row of rows) {
    const courseId = String(row.courseId._id);
    const cohortId = String(row.cohortId._id);
    const task = assessments.find(
      (item) => String(item.courseId) === courseId && String(item.cohortId) === cohortId,
    );
    const submission = submissions.find((item) => task && String(item.assessmentId) === String(task._id));
    const exam = exams.find(
      (item) => String(item.courseId) === courseId && String(item.cohortId) === cohortId,
    );
    const attempt = attempts.find((item) => exam && String(item.examId) === String(exam._id));
    const relatedSessions = sessions.filter(
      (item) => String(item.courseId) === courseId && String(item.cohortId) === cohortId,
    );
    const attendance = attendancePercent(
      relatedSessions.filter((item) => item.mode === row.learningMode),
      req.student._id,
    );
    const caScore = submission?.score;
    const examScore = attempt?.submittedAt ? attempt.score : null;
    const overall =
      attendance == null ? null : overallScore({ examScore, caScore, attendance });
    let certificate = certificates.find((item) => String(item.courseId) === courseId) || null;

    if (overall != null && overall >= 50 && !certificate) {
      try {
        certificate = await Certificate.create({
          userId: req.student._id,
          courseId: row.courseId._id,
          enrollmentId: row._id,
          verificationCode: crypto.randomBytes(8).toString("hex"),
        });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        certificate = await Certificate.findOne({
          userId: req.student._id,
          courseId: row.courseId._id,
        });
      }
    }

    results.push({
      course: row.courseId.title,
      cohort: row.cohortId.name,
      learningMode: row.learningMode,
      attendance,
      caScore: caScore ?? null,
      examScore,
      overall,
      certificate: certificate
        ? { code: certificate.verificationCode, issuedAt: certificate.issuedAt }
        : null,
      status: certificate ? "CERTIFIED" : overall == null ? "IN_PROGRESS" : "RESULTS_READY",
    });
  }

  return res.json({
    weights: { exam: 50, ca: 30, attendance: 20 },
    results,
  });
});

router.get("/certificates", async (req, res) => {
  const certificates = await Certificate.find({ userId: req.student._id }).populate(
    "courseId",
    "title school",
  );
  return res.json({
    certificates: certificates.map((item) => ({
      id: item._id,
      course: item.courseId?.title,
      school: item.courseId?.school,
      code: item.verificationCode,
      issuedAt: item.issuedAt,
      student: `${req.student.firstName} ${req.student.lastName}`,
      studentId: req.student.studentId,
    })),
  });
});

router.get("/cohort", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  const cohortIds = [...new Set(rows.map((row) => String(row.cohortId._id)))];
  const cohorts = await Cohort.find({ _id: { $in: cohortIds } });
  const members = await Enrollment.find({ cohortId: { $in: cohortIds }, status: "ACTIVE" }).populate(
    "userId",
    "firstName lastName location avatarUrl",
  );

  return res.json({
    cohorts: cohorts.map((cohort) => {
      const seen = new Set();
      const people = [];
      members
        .filter((member) => String(member.cohortId) === String(cohort._id) && member.userId)
        .forEach((member) => {
          const id = String(member.userId._id);
          if (seen.has(id)) return;
          seen.add(id);
          people.push({
            id: member.userId._id,
            name: `${member.userId.firstName} ${member.userId.lastName}`,
            location: member.userId.location || "",
            avatarUrl: member.userId.avatarUrl || "",
          });
        });
      return {
        id: cohort._id,
        name: cohort.name,
        school: cohort.school,
        members: people,
      };
    }),
  });
});

const presentMessage = (message) => ({
  id: message._id,
  body: message.body,
  createdAt: message.createdAt,
  author: message.userId
    ? `${message.userId.firstName} ${message.userId.lastName}`
    : "Student",
  avatarUrl: message.userId?.avatarUrl || "",
  staff: message.userId?.role && message.userId.role !== "STUDENT",
  replyTo: message.replyTo
    ? {
        id: message.replyTo._id,
        body: message.replyTo.body,
        author: message.replyTo.userId
          ? `${message.replyTo.userId.firstName} ${message.replyTo.userId.lastName}`
          : "Student",
      }
    : null,
});

router.get("/cohort/:id/messages", async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  if (!rows.some((row) => String(row.cohortId._id) === req.params.id)) {
    return res.status(403).json({ error: true, message: "You are not in this cohort." });
  }
  const messages = await CohortMessage.find({ cohortId: req.params.id })
    .populate("userId", "firstName lastName role avatarUrl")
    .populate({
      path: "replyTo",
      select: "body userId",
      populate: { path: "userId", select: "firstName lastName" },
    })
    .sort({ createdAt: 1 })
    .limit(200);
  return res.json({ messages: messages.map(presentMessage) });
});

router.post("/cohort/:id/messages", portalWriteLimiter, async (req, res) => {
  const rows = await enrollmentsFor(req.student._id);
  if (!rows.some((row) => String(row.cohortId._id) === req.params.id)) {
    return res.status(403).json({ error: true, message: "You are not in this cohort." });
  }
  const body = clean(req.body?.body, 500);
  if (body.length < 1) {
    return res.status(400).json({ error: true, message: "Write a message first." });
  }
  let replyTo = null;
  if (req.body?.replyTo) {
    replyTo = await CohortMessage.findOne({
      _id: req.body.replyTo,
      cohortId: req.params.id,
    });
    if (!replyTo) {
      return res.status(404).json({ error: true, message: "That message is no longer in this chat." });
    }
  }
  const message = await CohortMessage.create({
    cohortId: req.params.id,
    userId: req.student._id,
    body,
    replyTo: replyTo?._id || null,
  });
  const saved = await CohortMessage.findById(message._id)
    .populate("userId", "firstName lastName role avatarUrl")
    .populate({
      path: "replyTo",
      select: "body userId",
      populate: { path: "userId", select: "firstName lastName" },
    });
  return res.status(201).json({ message: presentMessage(saved) });
});

router.get("/support", async (req, res) => {
  const [faqs, tickets] = await Promise.all([
    Faq.find({ status: "published" }).sort({ sortOrder: 1, createdAt: -1 }),
    SupportTicket.find({ userId: req.student._id }).sort({ createdAt: -1 }),
  ]);
  return res.json({
    faqs: faqs.map((faq) => ({
      id: faq._id,
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
    })),
    tickets: tickets.map((ticket) => ({
      id: ticket._id,
      subject: ticket.subject,
      message: ticket.message,
      status: ticket.status,
      createdAt: ticket.createdAt,
      replies: ticket.replies.map((reply) => ({
        body: reply.body,
        createdAt: reply.createdAt,
      })),
    })),
  });
});

router.post("/support", portalWriteLimiter, async (req, res) => {
  const subject = clean(req.body?.subject, 160);
  const message = clean(req.body?.message, 4000);
  if (subject.length < 3 || message.length < 10) {
    return res.status(400).json({
      error: true,
      message: "Add a subject and a short description of what you need.",
    });
  }
  const ticket = await SupportTicket.create({
    userId: req.student._id,
    subject,
    message,
  });
  return res.status(201).json({
    error: false,
    message: "Your message has been sent to ASCES support.",
    ticket: { id: ticket._id, subject: ticket.subject, status: ticket.status },
  });
});

export default router;
