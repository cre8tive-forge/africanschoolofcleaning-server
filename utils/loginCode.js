export const generateLoginCode = () => {
  return Math.floor(
    100000 + Math.random() * 900000,
  ).toString();
};

export const getLoginCodeExpiry = (
  minutes = 10,
) => {
  return new Date(
    Date.now() + minutes * 60 * 1000,
  );
};