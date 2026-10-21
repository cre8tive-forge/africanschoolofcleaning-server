import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    fullname: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    country: {
      type: String,
      trim: true,
      default: "Nigeria",
    },

    status: {
      type: String,
      enum: ["pending", "published", "rejected"],
      default: "pending",
    },
  },
  {
    timestamps: true,
    collection: "reviews",
  },
);

reviewSchema.index({ product: 1, status: 1 });
reviewSchema.index({ user: 1 });

export const Review =
  mongoose.models.Review ||
  mongoose.model("Review", reviewSchema);