import mongoose from "mongoose";
import { schemaOptions } from "./schemaOptions.js";

const auditSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    action: { type: String, required: true, index: true, maxlength: 80 },
    entityType: { type: String, required: true, maxlength: 60 },
    entityId: { type: String, default: "", maxlength: 80 },
    ipAddress: { type: String, default: "", maxlength: 80 },
    userAgent: { type: String, default: "", maxlength: 250 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  schemaOptions,
);

export const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditSchema);
