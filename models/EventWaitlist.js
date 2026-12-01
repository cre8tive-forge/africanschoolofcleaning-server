import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const eventWaitlistSchema = new mongoose.Schema(
  {
    listKey: { type: String, required: true, trim: true, maxlength: 80, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 180 },
    whatsapp: { type: String, required: true, trim: true, maxlength: 40 },
    country: { type: String, required: true, trim: true, maxlength: 80 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    companyName: { type: String, required: true, trim: true, maxlength: 180 },
    attendanceMode: { type: String, default: "", trim: true, maxlength: 40 },
    source: { type: String, default: "", maxlength: 180 },
  },
  schemaOptions,
);

eventWaitlistSchema.index({ listKey: 1, email: 1 }, { unique: true });

export const EventWaitlist =
  mongoose.models.EventWaitlist || mongoose.model("EventWaitlist", eventWaitlistSchema);
