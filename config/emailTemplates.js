import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatesDir = path.join(__dirname, "../templates");

const templateNames = [
  "welcomeMail",
  "loginCodeMail",
  "passwordChangedMail",
  "passwordResetMail",
  "setPasswordMail",
  "accountCreatedMail",
];

export const {
  welcomeMail,
  loginCodeMail,
  passwordChangedMail,
  passwordResetMail,
  setPasswordMail,
  accountCreatedMail,
} = Object.fromEntries(
  templateNames.map((name) => [
    name,
    fs.readFileSync(path.join(templatesDir, `${name}.html`), "utf-8"),
  ]),
);