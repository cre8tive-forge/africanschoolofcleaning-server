import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const schoolSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    path: { type: String, default: "" },
    modes: { type: [String], default: ["ONLINE"] },
    modeLabel: { type: String, default: "Online" },
    introVideo: { type: String, default: "" },
    portraitVideo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    startsAt: { type: String, default: "" },
    paragraphs: { type: [String], default: [] },
    serviceListLabel: { type: String, default: "" },
    serviceList: { type: [String], default: [] },
    certificationTitle: { type: String, default: "", maxlength: 180 },
    certificationText: { type: String, default: "", maxlength: 500 },
    sortOrder: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const School = mongoose.models.School || mongoose.model("School", schoolSchema);
