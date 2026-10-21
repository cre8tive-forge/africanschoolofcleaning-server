import mongoose from "mongoose";

const timestampSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: "timestamps",
  },
);

export const Timestamp =
  mongoose.models.Timestamp ||
  mongoose.model("Timestamp", timestampSchema);