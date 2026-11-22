import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const resourceSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "" },
    url: { type: String, trim: true, default: "" },
    type: { type: String, default: "LINK" },
  },
  { _id: true },
);

const lessonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    content: { type: String, default: "" },
    videoUrl: { type: String, default: "" },
    thumbnailUrl: { type: String, default: "" },
    durationMinutes: { type: Number, default: 0, min: 0, max: 10000 },
    sortOrder: { type: Number, default: 0 },
    isPreview: { type: Boolean, default: false },
    published: { type: Boolean, default: false },
    resources: { type: [resourceSchema], default: [] },
  },
  { _id: true },
);

const moduleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
    lessons: { type: [lessonSchema], default: [] },
  },
  { _id: true },
);

const courseSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    school: { type: String, required: true, trim: true },
    schoolSlug: { type: String, required: true, trim: true, index: true },
    category: { type: String, default: "Professional Cleaning" },
    shortDescription: { type: String, default: "", maxlength: 500 },
    description: { type: String, default: "" },
    price: { type: Number, required: true, min: 0 },
    onlinePrice: { type: Number, default: 0, min: 0 },
    physicalPrice: { type: Number, default: 0, min: 0 },
    certificationTitle: { type: String, default: "", maxlength: 180 },
    priceConfirmed: { type: Boolean, default: false },
    currency: { type: String, default: "NGN" },
    duration: { type: String, default: "One cohort" },
    level: { type: String, default: "Foundation" },
    imageUrl: { type: String, default: "" },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: false },
    enrollmentOpen: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 100 },
    learningModes: {
      type: [{ type: String, enum: ["ONLINE", "PHYSICAL"] }],
      default: ["ONLINE", "PHYSICAL"],
    },
    iconKey: { type: String, default: "book" },
    modules: { type: [moduleSchema], default: [] },
  },
  schemaOptions,
);

courseSchema.index({ published: 1, schoolSlug: 1, featured: -1, sortOrder: 1 });

export const Course = mongoose.models.Course || mongoose.model("Course", courseSchema);
