import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const freeLeadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 180 },
    whatsapp: { type: String, required: true, trim: true, maxlength: 40 },
    country: { type: String, default: "", trim: true, maxlength: 80 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    businessName: { type: String, required: true, trim: true, maxlength: 180 },
  },
  schemaOptions,
);

export const FreeLead =
  mongoose.models.FreeLead || mongoose.model("FreeLead", freeLeadSchema);
