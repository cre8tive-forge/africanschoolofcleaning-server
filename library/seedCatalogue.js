// import { courses, packages, cohorts } from "../../CLIENT/DATA/catalogue.js";
// import { Course } from "../models/Course.js";
// import { Package } from "../models/Package.js";
// import { Cohort } from "../models/Cohort.js";

const insertIfMissing = async (Model, rows) => {
  let inserted = 0;

  for (const row of rows) {
    const exists = await Model.exists({ slug: row.slug });
    if (exists) continue;
    await Model.create(row);
    inserted += 1;
  }

  return inserted;
};

// export const seedCatalogue = async () => {
//   const [courseCount, packageCount, cohortCount] = await Promise.all([
//     insertIfMissing(Course, courses),
//     insertIfMissing(Package, packages),
//     insertIfMissing(Cohort, cohorts),
//   ]);

//   if (courseCount || packageCount || cohortCount) {
//     console.log(
//       `Catalogue seed added ${courseCount} courses, ${packageCount} packages, ${cohortCount} cohorts.`,
//     );
//   }
// };
