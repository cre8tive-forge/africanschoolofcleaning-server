import { sendEmail } from "./zohoMail.js";


export const sendTemplateEmail = async ({
  to,
  subject,
  template,
  variables = {},
}) => {
  let html = template;

  html = html.replace(
    /{{#each (\w+)}}([\s\S]*?){{\/each}}/g,
    (_, key, block) => {
      const items = variables[key];
      if (!Array.isArray(items)) return "";

      return items
        .map((item) => {
          let rowHtml = block;
          rowHtml = rowHtml.replace(/{{this\.(\w+)}}/g, (_, field) =>
            String(item[field] ?? ""),
          );
          return rowHtml;
        })
        .join("");
    },
  );

  Object.entries(variables).forEach(([key, value]) => {
    html = html.replaceAll(`{{${key}}}`, String(value ?? ""));
  });

  return sendEmail({
    to,
    subject,
    html,
  });
};
