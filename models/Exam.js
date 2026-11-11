import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const questionSchema = new mongoose.Schema(
  {
    prompt: { type: String, required: true, maxlength: 1000 },
    options: { type: [String], default: [] },
    correctIndex: { type: Number, required: true, min: 0 },
  },
  { _id: true },
);

const examSchema = new mongoose.Schema(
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
    instructions: { type: String, default: "", maxlength: 3000 },
    opensAt: { type: Date, required: true },
    closesAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 60, min: 10, max: 240 },
    maxScore: { type: Number, default: 100, min: 1, max: 100 },
    questions: { type: [questionSchema], default: [] },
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

export const Exam = mongoose.models.Exam || mongoose.model("Exam", examSchema);
