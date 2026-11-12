import { Timestamp } from "../models/Timestamp.js";

export const touch = async (type) => {
  const key = String(type || "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
  if (!key) return;
  await Timestamp.updateOne(
    { type: key },
    { $set: { updatedAt: new Date() } },
    { upsert: true },
  );
};
