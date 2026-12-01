import express from "express";
import rateLimit from "express-rate-limit";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import hpp from "hpp";
import mongoSanitize from "express-mongo-sanitize";

import connectToDatabase from "./library/mongodb.js";
import { connectRedis } from "./config/redis.js";

import sitemapRoute from "./routes/sitemapRoute.js";
import loginRoute from "./routes/loginRoute.js";
import forgotPasswordRoute from "./routes/forgotPasswordRoute.js";
import resetPasswordRoute from "./routes/resetPasswordRoute.js";
import setPasswordRoute from "./routes/setPasswordRoute.js";
import changePasswordRoute from "./routes/changePasswordRoute.js";
import profileRoute from "./routes/profileRoute.js";
import settingsRoute from "./routes/settingsRoute.js";
import blogRoute from "./routes/blogRoute.js";
import catalogueRoute from "./routes/catalogueRoute.js";
import testimonialRoute from "./routes/testimonialRoute.js";
import checkoutRoute, { paystackWebhook } from "./routes/checkoutRoute.js";
import portalRoute from "./routes/portalRoute.js";
import adminRoute from "./routes/adminRoute.js";
import staffRoute from "./routes/staffRoute.js";
import identityRoute from "./routes/identityRoute.js";
import {
  faqRoute,
  galleryRoute,
  newsletterRoute,
  timestampRoute,
} from "./routes/contentRoute.js";
import contactRoute from "./routes/contactRoute.js";
import consultationRoute from "./routes/consultationRoute.js";
import eventRoute from "./routes/eventRoute.js";
import waitlistRoute from "./routes/waitlistRoute.js";
import eventWaitlistRoute from "./routes/eventWaitlistRoute.js";
import { seedCatalogue } from "./library/seedCatalogue.js";
import { clearTestimonialPhotos } from "./routes/testimonialRoute.js";
import { seedAcademic } from "./library/seedAcademic.js";
import { seedSuperAdmin } from "./library/seedSuperAdmin.js";
import { seedFaqs } from "./library/seedFaqs.js";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config({
  path: path.join(path.dirname(fileURLToPath(import.meta.url)), ".env"),
});
const app = express();
const PORT = process.env.PORT || 5000;
app.set("trust proxy", 1);

const allowedOrigins = [
  "https://africanschoolofcleaning.vercel.app",
  "https://africanschoolofcleaning.com",
  "https://www.africanschoolofcleaning.com",
  "http://localhost:5173",
  "http://localhost:5174",
  "https://ascesafrica.vercel.app",
  "https://africanschoolofcleaning.vercel.app",
];

const originAllowed = (origin) => {
  const value = String(origin || "").toLowerCase();
  if (allowedOrigins.includes(value)) return true;
  try {
    const url = new URL(value);
    const preview =
      url.protocol === "https:" &&
      url.hostname.endsWith(".vercel.app") &&
      (url.hostname.startsWith("africanschoolofcleaning") ||
        url.hostname.startsWith("ascesafrica"));
    return preview;
  } catch {
    return false;
  }
};

const corsOptions = {
  origin(origin, callback) {
    if (!origin || originAllowed(origin)) {
      return callback(null, true);
    }
    console.error("Origin not allowed:", origin);
    return callback(new Error("Origin not allowed"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-CSRF-Token"],
  maxAge: 86400,
};

app.post(
  "/api/checkout/webhook",
  express.raw({ type: "application/json", limit: "100kb" }),
  paystackWebhook,
);

app.use(helmet());
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "80kb" }));
app.use(
  express.urlencoded({
    extended: false,
    limit: "20kb",
  }),
);

app.use(cookieParser());

app.use(hpp());

app.use(mongoSanitize());

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/ping", (req, res) => {
  return res.status(200).send("pong");
});

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: true,
      message: "Too many requests. Please wait and try again.",
    },
  }),
);

app.use("/", sitemapRoute);
app.use("/api/auth", loginRoute);
app.use("/api/password/forgot", forgotPasswordRoute);
app.use("/api/password/reset", resetPasswordRoute);
app.use("/api/password/set", setPasswordRoute);
app.use("/api/password/change", changePasswordRoute);
app.use("/api/profile", profileRoute);
app.use("/api/settings", settingsRoute);
app.use("/api/blog", blogRoute);
app.use("/api/catalogue", catalogueRoute);
app.use("/api/testimonials", testimonialRoute);
app.use("/api/checkout", checkoutRoute);
app.use("/api/portal", portalRoute);
app.use("/api/admin", adminRoute);
app.use("/api/staff", staffRoute);
app.use("/api/identity", identityRoute);
app.use("/api/faq", faqRoute);
app.use("/api/gallery", galleryRoute);
app.use("/api/newsletter", newsletterRoute);
app.use("/api/contact", contactRoute);
app.use("/api/consultation", consultationRoute);
app.use("/api/events", eventRoute);
app.use("/api/waitlist", waitlistRoute);
app.use("/api/event-waitlist", eventWaitlistRoute);
app.use("/api/timestamp", timestampRoute);
app.use((req, res) => {
  return res.status(404).json({
    error: true,
    message: "The requested resource was not found.",
  });
});
app.use((error, req, res, next) => {
  console.error("Application error:", error.message);
  if (res.headersSent) {
    return next(error);
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({
      error: true,
      message: "Request payload is too large.",
    });
  }
  if (error.message === "Origin not allowed") {
    return res.status(403).json({
      error: true,
      message: "Access from this origin is not permitted.",
    });
  }
  return res.status(500).json({
    error: true,
    message: "An unexpected server error occurred.",
  });
});
const startServer = async () => {
  try {
    await connectToDatabase();
    await seedCatalogue();
    await clearTestimonialPhotos();
    // await seedAcademic();
    // await seedSuperAdmin();
    await seedFaqs();

    await connectRedis();

    app.listen(PORT, () => {
      console.log(`ASCES API listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};
startServer();
