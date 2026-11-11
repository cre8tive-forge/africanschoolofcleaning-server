import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const certificateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    enrollmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Enrollment",
      required: true,
    },
    verificationCode: { type: String, required: true, unique: true, index: true },
    issuedAt: { type: Date, default: Date.now },
  },
  schemaOptions,
);

certificateSchema.index({ userId: 1, courseId: 1 }, { unique: true });

export const Certificate =
  mongoose.models.Certificate || mongoose.model("Certificate", certificateSchema);
