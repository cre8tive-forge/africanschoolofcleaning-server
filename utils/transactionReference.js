import crypto from "crypto";

export const generateTransactionReference = (
  prefix = "TRX",
) => {
  const random = crypto
    .randomBytes(6)
    .toString("hex")
    .toUpperCase();

  return `${prefix}-${Date.now()}-${random}`;
};