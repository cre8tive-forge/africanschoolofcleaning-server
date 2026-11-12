import mongoose from "mongoose";

const mediaSchema = new mongoose.Schema(
  {
    url: { type: String, default: "" },
    publicId: { type: String, default: "" },
  },
  { _id: false },
);

const testimonialSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, trim: true, default: "", maxlength: 160 },
    quote: { type: String, trim: true, default: "", maxlength: 600 },
    image: { type: mediaSchema, default: () => ({}) },
    video: { type: mediaSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "testimonials" },
);

export const Testimonial =
  mongoose.models.Testimonial || mongoose.model("Testimonial", testimonialSchema);
