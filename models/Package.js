import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const packageSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    school: { type: String, required: true, trim: true },
    schoolSlug: { type: String, required: true, trim: true, index: true },
    shortDescription: { type: String, default: "", maxlength: 500 },
    description: { type: String, default: "" },
    price: { type: Number, required: true, min: 0 },
    physicalPrice: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "NGN" },
    priceConfirmed: { type: Boolean, default: false },
    courseSlugs: { type: [String], default: [] },
    published: { type: Boolean, default: false },
    enrollmentOpen: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 100 },
    iconKey: { type: String, default: "book" },
  },
  schemaOptions,
);

export const Package =
  mongoose.models.Package || mongoose.model("Package", packageSchema);
