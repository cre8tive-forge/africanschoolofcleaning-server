import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const attendanceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["JOINED", "PRESENT", "ABSENT", "LATE", "EXCUSED"],
      default: "JOINED",
    },
    joinedAt: { type: Date, default: null },
    lastSeenAt: { type: Date, default: null },
    markedAt: { type: Date, default: Date.now },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    note: { type: String, default: "", maxlength: 240 },
  },
  { _id: false },
);

const classSessionSchema = new mongoose.Schema(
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
    moduleId: { type: mongoose.Schema.Types.ObjectId, default: null },
    agenda: { type: String, default: "", maxlength: 2000 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    mode: { type: String, enum: ["ONLINE", "PHYSICAL"], default: "ONLINE" },
    joinUrl: { type: String, default: "", maxlength: 500 },
    location: { type: String, default: "", maxlength: 180 },
    status: {
      type: String,
      enum: ["SCHEDULED", "COMPLETED", "CANCELLED"],
      default: "SCHEDULED",
    },
    attendance: { type: [attendanceSchema], default: [] },
  },
  schemaOptions,
);

classSessionSchema.index({ courseId: 1, cohortId: 1, startsAt: 1 });

export const ClassSession =
  mongoose.models.ClassSession || mongoose.model("ClassSession", classSessionSchema);
