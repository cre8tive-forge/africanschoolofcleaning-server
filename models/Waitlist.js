import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const waitlistSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 180, unique: true },
    whatsapp: { type: String, required: true, trim: true, maxlength: 40 },
    callNumber: { type: String, required: true, trim: true, maxlength: 40 },
    country: { type: String, default: "", trim: true, maxlength: 80 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    source: { type: String, default: "", maxlength: 180 },
  },
  schemaOptions,
);

export const Waitlist = mongoose.models.Waitlist || mongoose.model("Waitlist", waitlistSchema);
