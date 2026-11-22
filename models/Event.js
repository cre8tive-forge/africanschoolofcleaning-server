import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const eventSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: "", maxlength: 1200 },
    theme: { type: String, default: "", trim: true, maxlength: 180 },
    eventAt: { type: Date, required: true },
    link: { type: String, required: true, trim: true, maxlength: 500 },
    buttonLabel: { type: String, default: "View event", trim: true, maxlength: 40 },
    flyer: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    published: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Event = mongoose.models.Event || mongoose.model("Event", eventSchema);
