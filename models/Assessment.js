import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const assessmentSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    cohortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cohort",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    instructions: { type: String, required: true, maxlength: 5000 },
    dueAt: { type: Date, required: true },
    maxScore: { type: Number, default: 100, min: 1, max: 100 },
    status: {
      type: String,
      enum: ["DRAFT", "PUBLISHED", "CLOSED"],
      default: "DRAFT",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  schemaOptions,
);

export const Assessment =
  mongoose.models.Assessment || mongoose.model("Assessment", assessmentSchema);
