import mongoose from "mongoose";

const blogCommentSchema = new mongoose.Schema(
  {
    name: {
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

    comment: {
      type: String,
      required: true,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
      default: "Nigeria",
    },

    blog: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Blog",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    status: {
      type: String,
      enum: ["pending", "published", "rejected", "spam"],
      default: "pending",
    },
  },
  {
    timestamps: true,
    collection: "blog_comments",
  },
);

blogCommentSchema.index({
  blog: 1,
  status: 1,
  createdAt: -1,
});

export const BlogComment =
  mongoose.models.BlogComment ||
  mongoose.model("BlogComment", blogCommentSchema);