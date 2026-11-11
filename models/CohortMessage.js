import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const messageSchema = new mongoose.Schema(
  {
    cohortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cohort",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CohortMessage",
      default: null,
    },
  },
  schemaOptions,
);

export const CohortMessage =
  mongoose.models.CohortMessage || mongoose.model("CohortMessage", messageSchema);
