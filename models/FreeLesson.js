import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const freeLessonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    youtubeUrl: { type: String, required: true, trim: true, maxlength: 400 },
    description: { type: String, default: "", maxlength: 500 },
    published: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  schemaOptions,
);

export const FreeLesson =
  mongoose.models.FreeLesson || mongoose.model("FreeLesson", freeLessonSchema);
