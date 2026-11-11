import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const activitySchema = new mongoose.Schema(
  {
    startsAt: { type: Date, required: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    explanation: { type: String, default: "" },
  },
  { _id: false },
);

const cohortSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    school: { type: String, required: true, trim: true },
    schoolSlug: { type: String, required: true, trim: true, index: true },
    courseSlugs: { type: [String], default: [] },
    year: { type: Number, required: true },
    intake: { type: String, required: true, trim: true },
    learningModes: {
      type: [{ type: String, enum: ["ONLINE", "PHYSICAL"] }],
      default: ["ONLINE", "PHYSICAL"],
    },
    registrationOpensAt: { type: Date, required: true },
    registrationClosesAt: { type: Date, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["DRAFT", "PUBLISHED", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },
    timetable: { type: [activitySchema], default: [] },
  },
  schemaOptions,
);

export const Cohort = mongoose.models.Cohort || mongoose.model("Cohort", cohortSchema);
