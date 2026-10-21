import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
    },

    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    reference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      required: true,
      default: "NGN",
      uppercase: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    method: {
      type: String,
      required: true,
      enum: [
        "Paystack",
        "Korapay",
        "Flutterwave",
        "Bank Transfer",
        "Other",
        "Store Credit`",
      ],
    },

    status: {
      type: String,
      enum: [
        "pending",
        "processing",
        "successful",
        "failed",
        "cancelled",
        "completed",
        "refunded",
      ],
      default: "pending",
    },

    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
    },

    paidAt: {
      type: Date,
    },

    verifiedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: "transactions",
  },
);

transactionSchema.index({ user: 1 });
transactionSchema.index({ order: 1 });
transactionSchema.index({ method: 1 });
transactionSchema.index({ status: 1 });
transactionSchema.index({ createdAt: -1 });

export const Transaction =
  mongoose.models.Transaction ||
  mongoose.model("Transaction", transactionSchema);
