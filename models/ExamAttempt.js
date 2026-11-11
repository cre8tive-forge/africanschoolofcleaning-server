import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    selectedIndex: { type: Number, default: -1 },
  },
  { _id: false },
);

const attemptSchema = new mongoose.Schema(
  {
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date, default: null },
    answers: { type: [answerSchema], default: [] },
    score: { type: Number, default: null },
  },
  schemaOptions,
);

attemptSchema.index({ examId: 1, userId: 1 }, { unique: true });

export const ExamAttempt =
  mongoose.models.ExamAttempt || mongoose.model("ExamAttempt", attemptSchema);
