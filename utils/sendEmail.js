import { sendEmail } from "./zohoMail.js";
import { emailLayout } from "../config/emailTemplates.js";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])
    .replace(/\r?\n/g, "<br />");

const fill = (html, variables, { escape = true } = {}) => {
  let output = html.replace(/{{#each (\w+)}}([\s\S]*?){{\/each}}/g, (_, key, block) => {
    const items = variables[key];
    if (!Array.isArray(items)) return "";
    return items
      .map((item) => block.replace(/{{this\.(\w+)}}/g, (_, field) => escapeHtml(item?.[field])))
      .join("");
  });
  Object.entries(variables).forEach(([key, value]) => {
    const next =
      key === "CONTENT" || key === "BUTTON_HTML" || key === "ATTENDANCE_LINE" || escape === false
        ? String(value ?? "")
        : escapeHtml(value);
    output = output.replaceAll(`{{${key}}}`, next);
  });
  return output;
};

export const sendTemplateEmail = async ({ to, subject, template, variables = {} }) => {
  const merged = {
    YEAR: String(new Date().getFullYear()),
    SUBJECT: subject,
    ...variables,
  };
  if (!merged.LOGO_URL) merged.LOGO_URL = "https://www.africanschoolofcleaning.com/logo.png";
  if (!merged.SUPPORT_EMAIL) {
    merged.SUPPORT_EMAIL = String(process.env.COMPANY_MAIL || "info@africanschoolofcleaning.com").replace(/'/g, "");
  }
  const content = fill(template, merged);
  const html = /^\s*<!doctype/i.test(content)
    ? content
    : fill(emailLayout, { ...merged, CONTENT: content });

  return sendEmail({ to, subject, html });
};
