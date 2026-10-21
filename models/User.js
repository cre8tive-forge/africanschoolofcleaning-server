import mongoose from "mongoose";

const savedAddressSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      trim: true,
      default: "Home",
    },

    firstname: {
      type: String,
      trim: true,
    },

    lastname: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
    },

    number: {
      type: String,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
    },

    apartment: {
      type: String,
      trim: true,
    },

    state: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    zipCode: {
      type: String,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
      default: "Nigeria",
    },

    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    _id: true,
  },
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    firstname: {
      type: String,
      required: true,
      trim: true,
    },

    lastname: {
      type: String,
      trim: true,
    },

    number: {
      type: String,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
      default: "Nigeria",
    },

    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },

    password: {
      type: String,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    mustChangePassword: {
      type: Boolean,
      default: false,
    },

    status: {
      type: String,
      enum: ["active", "suspended", "banned"],
      default: "active",
    },

    role: {
      type: String,
      enum: ["User", "Admin"],
      default: "User",
    },

    wishlist: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
      },
    ],

    addresses: {
      type: [savedAddressSchema],
      default: [],
    },

    resetToken: {
      type: String,
    },

    resetTokenExpires: {
      type: Date,
    },

    lastLoginAt: {
      type: Date,
    },
    balance: { type: Number, default: 0, min: 0 },
    cancellation: { type: Number, required: true, default: 5 },
  },
  {
    timestamps: true,
    collection: "users",
  },
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
