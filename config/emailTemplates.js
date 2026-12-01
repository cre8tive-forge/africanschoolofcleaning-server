import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const templatesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../templates");

const readTemplate = (name) => fs.readFileSync(path.join(templatesDir, `${name}.html`), "utf-8");

export const emailLayout = readTemplate("layout");

const templateNames = [
  "welcomeMail",
  "loginCodeMail",
  "passwordChangedMail",
  "passwordResetMail",
  "setPasswordMail",
  "accountCreatedMail",
  "waitlistApplicant",
  "waitlistNotice",
  "eventWaitlistApplicant",
  "eventWaitlistNotice",
  "bulkMail",
  "staffInvite",
  "supportReply",
  "consultationReceived",
  "consultationNotice",
  "consultationPaid",
  "consultationPaidNotice",
  "consultationTransfer",
  "newsletterWelcome",
  "paymentReceipt",
  "enrolmentTransfer",
  "contactNotice",
];

export const templates = Object.fromEntries(templateNames.map((name) => [name, readTemplate(name)]));

export const {
  welcomeMail,
  loginCodeMail,
  passwordChangedMail,
  passwordResetMail,
  setPasswordMail,
  accountCreatedMail,
  waitlistApplicant,
  waitlistNotice,
  eventWaitlistApplicant,
  eventWaitlistNotice,
  bulkMail,
  staffInvite,
  supportReply,
  consultationReceived,
  consultationNotice,
  consultationPaid,
  consultationPaidNotice,
  consultationTransfer,
  newsletterWelcome,
  paymentReceipt,
  enrolmentTransfer,
  contactNotice,
} = templates;
