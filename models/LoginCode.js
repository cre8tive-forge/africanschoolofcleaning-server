import mongoose from "mongoose";

const loginCodeSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    code: {
      type: String,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    used: {
      type: Boolean,
      default: false,
    },

    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: "login_codes",
  },
);

loginCodeSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

export const LoginCode =
  mongoose.models.LoginCode ||
  mongoose.model("LoginCode", loginCodeSchema);