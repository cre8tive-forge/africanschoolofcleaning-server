import { Faq } from "../models/Faq.js";
import { Timestamp } from "../models/Timestamp.js";
import { touch } from "./touchStamp.js";

const faqs = [
  {
    category: "General",
    question: "What is ASCES Africa?",
    answer:
      "ASCES Africa is the African School of Cleaning and Environmental Sustainability. It trains beginners and people already working in cleaning in professional cleaning skills, cleaning business systems, environmental sustainability, and staff development.",
  },
  {
    category: "General",
    question: "Who can train with ASCES?",
    answer:
      "The schools are for beginners and for people already practising in the cleaning business. You can join to build a foundation before you specialise, or to upgrade the skills you already use at work.",
  },
  {
    category: "General",
    question: "How do I enroll in a course?",
    answer:
      "Choose a school and a course, fill in your details, and complete enrollment. After your place is confirmed, log in to the student portal, check your class timetable, and start learning with your classmates.",
  },
  {
    category: "General",
    question: "How do I pay for a course?",
    answer:
      "Payment is completed during enrollment. Card payment confirms the account immediately. A bank transfer is confirmed by ASCES after the receipt is sent on WhatsApp. Do not pay a second time while a transfer is still being confirmed.",
  },
  {
    category: "General",
    question: "Where do I learn after I enroll?",
    answer:
      "Learning continues in the student portal. You will see your course, your class timetable, and your assessments there.",
  },
  {
    category: "General",
    question: "Can I take more than one course?",
    answer:
      "Yes. Each school is made of separate courses. You can start with the course that matches your goal and add another course when you are ready to specialise or to strengthen another part of the business.",
  },
  {
    category: "School",
    question: "What schools does ASCES offer?",
    answer:
      "ASCES has four schools: the School of Professional Cleaning, the School of Cleaning Business, the School of Environmental Sustainability, and the School of Professional Staff Development.",
  },
  {
    category: "School",
    question: "Which schools are online, and which are also physical?",
    answer:
      "The School of Cleaning Business is online only. The School of Professional Cleaning, the School of Environmental Sustainability, and the School of Professional Staff Development are both online and physical. Where both are available, you choose the mode when you enroll.",
  },
  {
    category: "School",
    question: "What is the School of Professional Cleaning for?",
    answer:
      "This school is for beginners and for people already practising who need the foundation of a professional cleaning business. It covers technical knowledge, practical cleaning skills, safe procedures, eco-friendly products and chemical agents, machinery and equipment, and professional service delivery. Take it to build a strong foundation before you specialise, or to upgrade your skills.",
  },
  {
    category: "School",
    question: "What courses are in the School of Professional Cleaning?",
    answer:
      "There are five service courses: Professional Space Cleaning Service, for domestic and industrial space cleaning; Professional Rug and Carpet Cleaning Service; Professional Upholstery Cleaning Service; Professional Laundry Care Service; and Professional Fumigation and Pest Management.",
  },
  {
    category: "School",
    question: "What is the School of Cleaning Business for?",
    answer:
      "This school focuses on entrepreneurship, business systems, profitability, and branding, so a cleaning business in Africa can grow in a sustainable way. It is taught online only.",
  },
  {
    category: "School",
    question: "What courses are in the School of Cleaning Business?",
    answer:
      "The courses are Starting a Cleaning Company; Psychology Behind the Business of Cleaning; Structure in a Cleaning Business; Choosing a Target Niche and Pricing; Branding, Content Creation and Digital Marketing; Marketing and Sales in Your Cleaning Business; Securing Cleaning Contracts; Staff Management and Customer Service; Procurement and Inventory Management; and Accounting and Financial Management.",
  },
  {
    category: "School",
    question: "What is the School of Environmental Sustainability for?",
    answer:
      "This school focuses on responsible environmental cleaning and sustainable practices that help prevent or reduce unhealthy waste in the environment. It is available online and physically. The course in this school is Green Cleaning.",
  },
  {
    category: "School",
    question: "What is the School of Professional Staff Development for?",
    answer:
      "This school trains cleaning staff for the services and departments they work in, so the workplace is more effective and service delivery is stronger. It is available online and physically. The courses are Supervisory and Quality Control, Communications, Professional Laundry Care Technician Training, Professional Upholstery Technician Training, Professional Carpet Technician Training, and Pest Management and Fumigation Technician Training.",
  },
  {
    category: "School",
    question: "When does a school introductory video appear?",
    answer:
      "Each school page has a place for an introductory video. The video is shown when it is time for that school to start.",
  },
  {
    category: "Course",
    question: "What will I learn in Professional Space Cleaning Service?",
    answer:
      "You will learn professional cleaning for residential, commercial, and institutional spaces. The course covers cleaning procedures, surface identification, chemical selection, equipment handling, cleaning sequences, infection prevention, workplace safety, quality control, deep cleaning, and post-construction cleaning.",
  },
  {
    category: "Course",
    question: "What will I learn in Professional Rug and Carpet Cleaning Service?",
    answer:
      "You will learn carpet fibre identification, soil assessment, stain treatment, cleaning chemistry, and equipment selection. The course also covers extraction cleaning, low-moisture methods, drying, carpet care, safety, and quality assurance.",
  },
  {
    category: "Course",
    question: "What will I learn in Professional Upholstery Cleaning Service?",
    answer:
      "You will learn how to identify upholstery materials, assess fabric condition, and choose suitable chemicals, equipment, and techniques. The course covers stain removal, fabric testing, extraction cleaning, low-moisture methods, safe drying, colourfastness testing, and damage prevention.",
  },
  {
    category: "Course",
    question: "What will I learn in Professional Laundry Care Service?",
    answer:
      "You will learn fabric identification, garment sorting, stain treatment, detergent selection, washing, and drying. The course also covers ironing, pressing, folding, packaging, garment handling, laundry equipment, workplace safety, quality control, and laundry workflow.",
  },
  {
    category: "Course",
    question: "What will I learn in Professional Fumigation and Pest Management?",
    answer:
      "You will learn pest identification, inspection, integrated pest management, pesticide classifications, application methods, personal protective equipment, and chemical safety. The course also covers prevention, treatment planning, environmental care, post-treatment monitoring, and the regulatory requirements that govern professional pesticide application.",
  },
  {
    category: "Course",
    question: "What will I learn in Green Cleaning?",
    answer:
      "Green Cleaning is for cleaning professionals, business owners, facility managers, and anyone interested in environmentally responsible cleaning. It covers eco-conscious product selection, chemical safety, water and energy conservation, waste reduction, and sustainable cleaning practices.",
  },
  {
    category: "Course",
    question: "How is a course organised?",
    answer:
      "Each course is taught in numbered modules. A module has a title and the topics covered in that part of the training. Open the course page to see the full module list for that course.",
  },
  {
    category: "Course",
    question: "Do I need cleaning experience before I choose a course?",
    answer:
      "No. The School of Professional Cleaning is for beginners and for people already in the cleaning business. Choose the course that matches the service you want to learn. If you already run a cleaning business, the School of Cleaning Business courses cover how to structure, price, market, staff, and manage that business.",
  },
];

export const seedFaqs = async () => {
  let added = 0;

  for (const [index, faq] of faqs.entries()) {
    const existing = await Faq.findOne({ question: faq.question }).select("_id").lean();
    if (existing) continue;

    await Faq.create({
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      sortOrder: index + 1,
      status: "published",
    });
    added += 1;
  }

  if (added) {
    console.log(`FAQ seed added ${added} questions.`);
  }

  const [stamp, latest] = await Promise.all([
    Timestamp.findOne({ type: "faq" }).select("updatedAt").lean(),
    Faq.findOne({ status: "published" }).sort({ updatedAt: -1 }).select("updatedAt").lean(),
  ]);

  if (latest && (!stamp || new Date(latest.updatedAt) > new Date(stamp.updatedAt))) {
    await touch("faq");
  }
};
