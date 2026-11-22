import { schools } from "../data/curriculum.js";
import { cohorts as catalogueCohorts } from "../data/cohorts.js";
import { Course } from "../models/Course.js";
import { School } from "../models/School.js";
import { Package } from "../models/Package.js";
import { Cohort } from "../models/Cohort.js";
import { Timestamp } from "../models/Timestamp.js";
import { touch } from "./touchStamp.js";

const FEE_MARKER = "cataloguefee20261118";
const COHORT_MARKER = "cohortcalendar20261121";
const PRICE_MARKER = "prices20261121";
const SCHOOL_MARKER = "schoolprofile20261121";

const professionalFees = {
  "space-cleaning": 50000,
  "carpet-cleaning": 40000,
  "upholstery-cleaning": 40000,
  "laundry-care": 40000,
  "fumigation-pest-control": 40000,
};

const certificationBySchool = {
  "professional-cleaning": "Become an ASCES Certified Professional Cleaner",
  "cleaning-business": "Become an ASCES Certified Cleaning Business Professional",
  "professional-staff-development": "Become an ASCES Certified Cleaning Team Leader",
  "environmental-sustainability": "Become an ASCES Certified Green Cleaning Professional",
};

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
  const price = professionalFees[course.slug] || businessFees[course.slug] || 0;
  return {
    slug: course.slug,
    title: String(course.title || "").slice(0, 180),
    school: school.title,
    schoolSlug: school.slug,
    category: school.title,
    shortDescription: overview.slice(0, 240),
    description: overview,
    price,
    onlinePrice: price,
    physicalPrice: professionalFees[course.slug] || 0,
    certificationTitle: `ASCES Certified ${String(course.title || "").slice(0, 140)}`,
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
    shortDescription: "Five School of Professional Cleaning courses for ₦140,000. Save ₦70,000.",
    description:
      "Taken separately these courses are ₦210,000. The package is ₦140,000, so you save ₦70,000. Pay for all courses and save ₦70,000.",
    price: 140000,
    currency: "NGN",
    priceConfirmed: true,
    courseSlugs: [
      "space-cleaning",
      "carpet-cleaning",
      "upholstery-cleaning",
      "laundry-care",
      "fumigation-pest-control",
    ],
    published: true,
    enrollmentOpen: true,
    featured: true,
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

  const cohortPass = !(await Timestamp.exists({ type: COHORT_MARKER }));
  for (const cohort of catalogueCohorts) {
    const existing = await Cohort.findOne({ slug: cohort.slug }).select("_id").lean();
    if (!existing) {
      await Cohort.create(cohort);
      inserted += 1;
      continue;
    }
    if (cohortPass) {
      await Cohort.updateOne(
        { slug: cohort.slug },
        {
          $set: {
            name: cohort.name,
            intake: cohort.intake,
            registrationOpensAt: cohort.registrationOpensAt,
            registrationClosesAt: cohort.registrationClosesAt,
            startsAt: cohort.startsAt,
            endsAt: cohort.endsAt,
            timetable: cohort.timetable,
          },
        },
      );
      updated += 1;
    }
  }
  if (cohortPass) await touch(COHORT_MARKER);

  const pricePass = !(await Timestamp.exists({ type: PRICE_MARKER }));
  if (pricePass) {
    for (const [slug, amount] of Object.entries(professionalFees)) {
      const result = await Course.updateOne(
        { slug },
        {
          $set: {
            price: amount,
            onlinePrice: amount,
            physicalPrice: amount,
            priceConfirmed: true,
          },
        },
      );
      if (result.modifiedCount) updated += 1;
    }
    const packResult = await Package.updateOne(
      { slug: "complete-professional-cleaning" },
      {
        $set: {
          price: 140000,
          priceConfirmed: true,
          published: true,
          enrollmentOpen: true,
          shortDescription: "Five School of Professional Cleaning courses for ₦140,000. Save ₦70,000.",
          description:
            "Taken separately these courses are ₦210,000. The package is ₦140,000, so you save ₦70,000. Pay for all courses and save ₦70,000.",
        },
      },
    );
    if (packResult.modifiedCount) updated += 1;
    await Course.updateMany(
      { onlinePrice: { $in: [null, 0] }, price: { $gt: 0 } },
      [{ $set: { onlinePrice: "$price" } }],
    );
    await touch(PRICE_MARKER);
    await touch("catalogue");
  }

  const schoolPass = !(await Timestamp.exists({ type: SCHOOL_MARKER }));
  for (const [index, school] of schools.entries()) {
    const document = {
      slug: school.slug,
      title: school.title,
      path: school.path || `/schools/${school.slug}`,
      modes: school.modes || ["ONLINE"],
      modeLabel: school.modeLabel || "Online",
      introVideo: school.introVideo || "",
      startsAt: school.startsAt || "",
      paragraphs: school.paragraphs || [],
      serviceListLabel: school.serviceListLabel || "",
      serviceList: school.serviceList || [],
      certificationTitle: certificationBySchool[school.slug] || `Become an ASCES Certified ${school.title} professional`,
      certificationText: "This is the credential awarded when you complete this school and pass the assessment.",
      sortOrder: index + 1,
      published: true,
    };
    const existing = await School.findOne({ slug: school.slug }).select("_id").lean();
    if (!existing) {
      await School.create(document);
      inserted += 1;
      continue;
    }
    if (schoolPass) {
      await School.updateOne({ slug: school.slug }, { $set: document });
      updated += 1;
    }
  }
  if (schoolPass) {
    await touch(SCHOOL_MARKER);
    await touch("school");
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
