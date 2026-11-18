import { schools } from "../../CLIENT/src/data/curriculum.js";
import { cohorts as catalogueCohorts } from "../../CLIENT/DATA/catalogue.js";
import { Course } from "../models/Course.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { Timestamp } from "../models/Timestamp.js";
import { touch } from "./touchStamp.js";

const FEE_MARKER = "cataloguefee20261118";

const businessFees = {
  "psychology-of-cleaning-business": 30000,
  "structure-in-a-cleaning-business": 30000,
  "target-niche-and-pricing": 30000,
  "branding-and-digital-marketing": 30000,
  "marketing-and-sales": 30000,
  "cleaning-contracts": 30000,
  "staff-management-and-customer-service": 30000,
  "procurement-and-inventory": 30000,
  "accounting-and-financial-management": 30000,
};

const iconKeys = {
  "space-cleaning": "home",
  "carpet-cleaning": "layers",
  "upholstery-cleaning": "armchair",
  "laundry-care": "wind",
  "fumigation-pest-control": "shield",
  "starting-a-cleaning-company": "briefcase",
  "psychology-of-cleaning-business": "brain",
  "structure-in-a-cleaning-business": "branch",
  "target-niche-and-pricing": "target",
  "branding-and-digital-marketing": "pen",
  "marketing-and-sales": "trend",
  "cleaning-contracts": "file",
  "staff-management-and-customer-service": "users",
  "procurement-and-inventory": "package",
  "accounting-and-financial-management": "money",
  "green-cleaning": "book",
  "supervisory-and-quality-control": "clipboard",
  "professional-communication": "message",
  "laundry-care-technician": "wind",
  "upholstery-technician": "armchair",
  "carpet-technician": "layers",
  "fumigation-technician": "bug",
};

const lesson = (title, sortOrder) => ({
  title: String(title || "").slice(0, 180),
  content: String(title || ""),
  videoUrl: "",
  thumbnailUrl: "",
  durationMinutes: 0,
  sortOrder,
  isPreview: false,
  published: true,
  resources: [],
});

const courseDocument = (school, course, index) => {
  const overview = String(course.overview || "").trim();
  const price = businessFees[course.slug] || 0;
  return {
    slug: course.slug,
    title: String(course.title || "").slice(0, 180),
    school: school.title,
    schoolSlug: school.slug,
    category: school.title,
    shortDescription: overview.slice(0, 240),
    description: overview,
    price,
    priceConfirmed: price > 0,
    currency: "NGN",
    duration: "One cohort",
    level: "Foundation",
    imageUrl: "",
    featured: false,
    published: true,
    enrollmentOpen: true,
    sortOrder: index + 1,
    learningModes: school.modes?.includes("PHYSICAL") ? ["ONLINE", "PHYSICAL"] : ["ONLINE"],
    iconKey: iconKeys[course.slug] || "book",
    modules: (course.modules || []).map((module, moduleIndex) => ({
      title: String(module.title || "").slice(0, 180),
      description: "",
      sortOrder: moduleIndex + 1,
      lessons: (module.points || []).map((point, pointIndex) => lesson(point, pointIndex + 1)),
    })),
  };
};

const pricedSlugs = Object.keys(businessFees);

const packages = [
  {
    slug: "complete-professional-cleaning",
    title: "Complete Professional Cleaning Course",
    school: "School of Professional Cleaning",
    schoolSlug: "professional-cleaning",
    shortDescription: "The professional cleaning courses do not have a package price yet.",
    description: "This package is not on sale. The individual courses in this school do not have a published fee.",
    price: 0,
    currency: "NGN",
    priceConfirmed: false,
    courseSlugs: [
      "space-cleaning",
      "carpet-cleaning",
      "upholstery-cleaning",
      "laundry-care",
      "fumigation-pest-control",
    ],
    published: false,
    enrollmentOpen: false,
    featured: false,
    sortOrder: 6,
    iconKey: "book",
  },
  {
    slug: "complete-cleaning-business",
    title: "Complete Cleaning Business Programme",
    school: "School of Cleaning Business",
    schoolSlug: "cleaning-business",
    shortDescription: "Nine School of Cleaning Business courses for ₦200,000. Save ₦70,000.",
    description:
      "One payment covers the nine priced School of Cleaning Business courses. Taken separately they are ₦270,000. The package is ₦200,000, so you save ₦70,000. Starting a Cleaning Company is not included.",
    price: 200000,
    currency: "NGN",
    priceConfirmed: true,
    courseSlugs: pricedSlugs,
    published: true,
    enrollmentOpen: true,
    featured: true,
    sortOrder: 20,
    iconKey: "book",
  },
  {
    slug: "complete-staff-development",
    title: "Complete Staff Development Programme",
    school: "School of Professional Staff Development",
    schoolSlug: "professional-staff-development",
    shortDescription: "The staff development courses do not have a package price yet.",
    description: "This package is not on sale. The individual courses in this school do not have a published fee.",
    price: 0,
    currency: "NGN",
    priceConfirmed: false,
    courseSlugs: [
      "supervisory-and-quality-control",
      "professional-communication",
      "laundry-care-technician",
      "upholstery-technician",
      "carpet-technician",
      "fumigation-technician",
    ],
    published: false,
    enrollmentOpen: false,
    featured: false,
    sortOrder: 46,
    iconKey: "book",
  },
];

export const seedCatalogue = async () => {
  const feePass = !(await Timestamp.exists({ type: FEE_MARKER }));
  let inserted = 0;
  let updated = 0;

  for (const school of schools) {
    for (const [index, course] of school.courses.entries()) {
      const document = courseDocument(school, course, index);
      const existing = await Course.findOne({ slug: document.slug }).select("_id").lean();
      if (!existing) {
        await Course.create(document);
        inserted += 1;
        continue;
      }
      if (feePass) {
        await Course.updateOne({ slug: document.slug }, { $set: document });
        updated += 1;
      }
    }
  }

  for (const cohort of catalogueCohorts) {
    const existing = await Cohort.findOne({ slug: cohort.slug }).select("_id").lean();
    if (existing) continue;
    await Cohort.create(cohort);
    inserted += 1;
  }

  for (const pack of packages) {
    const existing = await Package.findOne({ slug: pack.slug }).select("_id").lean();
    if (!existing) {
      await Package.create(pack);
      inserted += 1;
      continue;
    }
    if (feePass) {
      await Package.updateOne({ slug: pack.slug }, { $set: pack });
      updated += 1;
    }
  }

  if (feePass) await touch(FEE_MARKER);
  if (inserted || updated) {
    await touch("catalogue");
    console.log(`Catalogue seed added ${inserted} records and updated ${updated}.`);
  }
};
