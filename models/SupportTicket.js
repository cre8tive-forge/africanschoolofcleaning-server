import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const replySchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const ticketSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subject: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    status: {
      type: String,
      enum: ["OPEN", "REPLIED", "CLOSED"],
      default: "OPEN",
    },
    replies: { type: [replySchema], default: [] },
  },
  schemaOptions,
);

export const SupportTicket =
  mongoose.models.SupportTicket || mongoose.model("SupportTicket", ticketSchema);
