import mongoose from "mongoose";

const contactSchema = new mongoose.Schema(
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

    number: {
      type: String,
      required: true,
      trim: true,
    },

    subject: {
      type: String,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
      default: "Nigeria",
    },

    status: {
      type: String,
      enum: ["unread", "read", "replied", "archived"],
      default: "unread",
    },

    repliedAt: {
      type: Date,
    },

    repliedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    collection: "contacts",
  },
);

export const Contact =
  mongoose.models.Contact || mongoose.model("Contact", contactSchema);
