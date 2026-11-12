import { Course } from "../models/Course.js";
import { Cohort } from "../models/Cohort.js";
import { ClassSession } from "../models/ClassSession.js";
import { Assessment } from "../models/Assessment.js";
import { Exam } from "../models/Exam.js";
import { Enrollment } from "../models/Enrollment.js";
import { Faq } from "../models/Faq.js";

const addDays = (date, days) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

export const seedAcademic = async () => {
  const indexes = await Enrollment.collection.indexes();
  for (const index of indexes) {
    const keys = Object.keys(index.key || {});
    if (index.unique && keys.join(",") === "userId,courseId,cohortId") {
      await Enrollment.collection.dropIndex(index.name);
    }
  }
  await Enrollment.syncIndexes();
  await Assessment.updateMany({ createdBy: null }, { $set: { status: "DRAFT" } });
  await Exam.updateMany({ createdBy: null }, { $set: { status: "DRAFT" } });

  const [courses, cohorts] = await Promise.all([
    Course.find({ published: true }),
    Cohort.find({ status: "PUBLISHED" }),
  ]);

  let sessions = 0;

  for (const course of courses) {
    const schoolCohorts = cohorts.filter((cohort) => cohort.schoolSlug === course.schoolSlug);
    for (const cohort of schoolCohorts) {
      const existingSessions = await ClassSession.countDocuments({
        courseId: course._id,
        cohortId: cohort._id,
      });
      if (!existingSessions) {
        const start = new Date(cohort.startsAt);
        await ClassSession.create([
          {
            courseId: course._id,
            cohortId: cohort._id,
            title: `${course.title} — first live class`,
            startsAt: addDays(start, 8),
            endsAt: new Date(addDays(start, 8).getTime() + 90 * 60 * 1000),
            mode: "ONLINE",
            joinUrl: "https://meet.google.com/asces-live",
            status: "SCHEDULED",
          },
          {
            courseId: course._id,
            cohortId: cohort._id,
            title: `${course.title} — practical class`,
            startsAt: addDays(start, 17),
            endsAt: new Date(addDays(start, 17).getTime() + 4 * 60 * 60 * 1000),
            mode: "PHYSICAL",
            location: "ASCES training floor",
            status: "SCHEDULED",
          },
        ]);
        sessions += 2;
      }

    }
  }

  // const faqCount = await Faq.countDocuments({ status: "published" });
  // if (!faqCount) {
  //   await Faq.insertMany([
  //     {
  //       question: "When can I mark attendance?",
  //       answer:
  //         "Online attendance is recorded when you join the class. Physical attendance can be confirmed in class. The percentage is calculated after each session ends, and only for the mode you enrolled in.",
  //       category: "Attendance",
  //       sortOrder: 1,
  //       status: "published",
  //     },
  //     {
  //       question: "When does the examination open?",
  //       answer:
  //         "Each exam has its own window on the cohort timetable. It stays closed until that window, and it also stays closed if your attendance is below the required level.",
  //       category: "Exams",
  //       sortOrder: 2,
  //       status: "published",
  //     },
  //     {
  //       question: "How are results calculated?",
  //       answer:
  //         "The current working rule is 50 percent examination, 30 percent continuous assessment, and 20 percent attendance. ASCES can change this before results are treated as final.",
  //       category: "Results",
  //       sortOrder: 3,
  //       status: "published",
  //     },
  //     {
  //       question: "Who can see the cohort chat?",
  //       answer:
  //         "Only students enrolled in that cohort, and ASCES staff. Phone numbers are not shown.",
  //       category: "Cohort",
  //       sortOrder: 4,
  //       status: "published",
  //     },
  //   ]);
  // }

  if (sessions) {
    console.log(`Academic seed added ${sessions} classes.`);
  }
};
