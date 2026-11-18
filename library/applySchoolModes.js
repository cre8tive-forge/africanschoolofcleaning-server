import mongoose from "mongoose";
import connectToDatabase from "./mongodb.js";
import { Course } from "../models/Course.js";
import { Cohort } from "../models/Cohort.js";
import { touch } from "./touchStamp.js";
import { schools } from "../../CLIENT/src/data/curriculum.js";

const lesson = (title, sortOrder) => ({
  title: title.slice(0, 180),
  content: title,
  videoUrl: "",
  thumbnailUrl: "",
  durationMinutes: 0,
  sortOrder,
  isPreview: false,
  published: true,
  resources: [],
});

await connectToDatabase();
console.log("updating", schools.length, "schools");

for (const school of schools) {
  console.log("modes", school.slug);
  await Course.updateMany(
    { schoolSlug: school.slug },
    { $set: { learningModes: school.modes } },
  );
  await Cohort.updateMany(
    { schoolSlug: school.slug },
    { $set: { learningModes: school.modes } },
  );

  for (const course of school.courses) {
    console.log("course", course.slug);
    await Course.updateOne(
      { slug: course.slug },
      {
        $set: {
          title: course.title.slice(0, 180),
          description: course.overview,
          shortDescription: course.overview.slice(0, 240),
          learningModes: school.modes,
          modules: course.modules.map((module, index) => ({
            title: module.title.slice(0, 180),
            description: "",
            sortOrder: index + 1,
            lessons: module.points.map((point, pointIndex) => lesson(point, pointIndex + 1)),
          })),
        },
      },
    );
  }
}

await touch("catalogue");
console.log("School modes and curriculum records updated.");
await mongoose.disconnect();
process.exit(0);
