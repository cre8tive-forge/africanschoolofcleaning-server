import { getFrontendUrl } from "../utils/frontendUrl.js";

export const clientOrigin = () => {
  const configured = String(getFrontendUrl() || "").replace(/\/$/, "");
  if (configured && !configured.includes("nishwascents")) return configured;
  return process.env.NODE_ENV === "production"
    ? "https://www.africanschoolofcleaning.com"
    : "http://localhost:5173";
};

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
  );
