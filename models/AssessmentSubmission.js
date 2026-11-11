import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const submissionSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    response: { type: String, default: "", maxlength: 8000 },
    submittedAt: { type: Date, default: Date.now },
    score: { type: Number, default: null },
    feedback: { type: String, default: "", maxlength: 2000 },
    gradedAt: { type: Date, default: null },
  },
  schemaOptions,
);

submissionSchema.index({ assessmentId: 1, userId: 1 }, { unique: true });

export const AssessmentSubmission =
  mongoose.models.AssessmentSubmission ||
  mongoose.model("AssessmentSubmission", submissionSchema);
