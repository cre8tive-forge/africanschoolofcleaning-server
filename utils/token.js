import crypto from "crypto";

export const generateToken = (bytes = 32) => {
  return crypto.randomBytes(bytes).toString("hex");
};

export const hashToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

export const generateTokenExpiry = (minutes = 30) => {
  return new Date(Date.now() + minutes * 60 * 1000);
};