import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import connectToDatabase from "./library/mongodb.js";
dotenv.config();

import authRoute from "./routes/authRoute.js";
import settingsRoute from "./routes/settingsRoute.js";
import blogRoute from "./routes/blogRoute.js";

const app = express();
app.set("trust proxy", true);
app.use(express.json());
app.use(cookieParser());

const allowedOrigins = [
  "https://africanschoolofcleaning.vercel.app",
  "http://localhost:5173",
  "http://localhost:5174",
  "https://africanschoolofcleaning.com",
  "https://api.africanschoolofcleaning.com",
  "https://www.africanschoolofcleaning.com",
  "www.africanschoolofcleaning.com",
  "http://localhost:5000",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin.toLowerCase())) {
        callback(null, true);
      } else {
        console.error("Blocked by CORS:", origin);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
  }),
);

app.options("*", cors());
app.get("/ping", (req, res) => {
  res.status(200).send("pong");
});

app.use("/api/auth", authRoute);
app.use("/api/settings", settingsRoute);
app.use("/api/blog", blogRoute);
connectToDatabase();

app.listen(process.env.PORT || 5000, () =>
  console.log(`Listening on PORT ${process.env.PORT}`),
);
