export const renderEmailTemplate = (
  template,
  variables = {},
) => {
  return Object.entries(variables).reduce(
    (content, [key, value]) => {
      return content.replace(
        new RegExp(
          `{{\\s*${key}\\s*}}`,
          "g",
        ),
        String(value ?? ""),
      );
    },
    template,
  );
};