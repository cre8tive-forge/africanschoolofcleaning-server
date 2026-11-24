import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const orderSchema = new mongoose.Schema(
  {
    reference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      index: true,
    },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    whatsapp: { type: String, required: true, trim: true, maxlength: 20 },
    country: { type: String, default: "", trim: true, maxlength: 80 },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    kind: { type: String, enum: ["COURSE", "PACKAGE", "CART"], required: true },
    items: {
      type: [
        {
          courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course" },
          title: { type: String, default: "" },
          learningMode: { type: String, enum: ["ONLINE", "PHYSICAL"] },
          amount: { type: Number, min: 0, default: 0 },
        },
      ],
      default: [],
    },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course", default: null },
    packageId: { type: mongoose.Schema.Types.ObjectId, ref: "Package", default: null },
    cohortId: { type: mongoose.Schema.Types.ObjectId, ref: "Cohort", required: true },
    learningMode: { type: String, enum: ["ONLINE", "PHYSICAL"], required: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "NGN" },
    status: {
      type: String,
      enum: ["PENDING", "AWAITING_PROOF", "PROCESSING", "PAID", "FAILED"],
      default: "PENDING",
      index: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    accountCreated: { type: Boolean, default: false },
    emailSent: { type: Boolean, default: false },
    paidAt: { type: Date, default: null },
    gateway: { type: String, default: "paystack" },
  },
  schemaOptions,
);

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
