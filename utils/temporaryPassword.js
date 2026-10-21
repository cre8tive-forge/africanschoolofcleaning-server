import crypto from "crypto";

export const generateTemporaryPassword = (
  length = 12,
) => {
  const characters =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

  const bytes = crypto.randomBytes(length);

  let password = "";

  for (let index = 0; index < length; index += 1) {
    password +=
      characters[bytes[index] %
        characters.length];
  }

  return password;
};