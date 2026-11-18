
import express from "express";
import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import validator from "validator";
import { randomBytes } from "crypto";

import { User } from "../models/User.js";
import { verifyRecaptcha } from "../utils/verifyRecaptcha.js";
import verifyToken from "../middleware/verifyToken.js";
import {
  loginLimiter,
  loginRateLimiter,
} from "../middleware/loginRateLimiter.js";
import { sanitizeUser } from "../library/publicUser.js";

const router = express.Router();

const dummyPasswordHash = await bcryptjs.hash(
  randomBytes(32).toString("hex"),
  12
);

const setAuthCookie = (res, token) => {
  const isProduction = process.env.NODE_ENV === "production";

  res.cookie("auth_token", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });
};

router.post("/login", loginRateLimiter, async (req, res) => {
  try {
    const { email, password, captchaToken } = req.body || {};

    // EMAIL VALIDATION

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        error: true,
        field: "email",
        code: "EMAIL_REQUIRED",
        message: "Please enter your email address.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail.length > 254 ||
      !validator.isEmail(normalizedEmail)
    ) {
      return res.status(400).json({
        error: true,
        field: "email",
        code: "INVALID_EMAIL",
        message: "Please enter a valid email address.",
      });
    }

    // PASSWORD VALIDATION

    if (typeof password !== "string" || !password) {
      return res.status(400).json({
        error: true,
        field: "password",
        code: "PASSWORD_REQUIRED",
        message: "Please enter your password.",
      });
    }

    if (password.length > 128) {
      return res.status(400).json({
        error: true,
        field: "password",
        code: "INVALID_PASSWORD_LENGTH",
        message: "Invalid email or password.",
      });
    }

    // CAPTCHA VALIDATION

    if (
      typeof captchaToken !== "string" ||
      !captchaToken ||
      captchaToken.length > 4096
    ) {
      return res.status(400).json({
        error: true,
        field: null,
        code: "CAPTCHA_REQUIRED",
        message: "Please complete the security verification.",
      });
    }

    const captchaValid = await verifyRecaptcha(captchaToken);

    if (!captchaValid) {
      return res.status(401).json({
        error: true,
        field: null,
        code: "CAPTCHA_FAILED",
        message: "Security verification failed. Please try again.",
      });
    }

    // FIND USER

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+passwordHash");

    // PASSWORD COMPARISON

    const passwordHash = user?.passwordHash || dummyPasswordHash;

    const isMatch = await bcryptjs.compare(password, passwordHash);

    if (!user || !user.passwordHash || !isMatch) {
      return res.status(401).json({
        error: true,
        field: "password",
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    // ACCOUNT STATUS

    if (!user.isActive) {
      return res.status(403).json({
        error: true,
        field: null,
        code: "ACCOUNT_INACTIVE",
        message: "Your account is currently unavailable. Please contact support.",
      });
    }

    // JWT CONFIGURATION

    if (
      !process.env.JWT_SECRET ||
      process.env.JWT_SECRET.length < 32
    ) {
      throw new Error("JWT_SECRET is missing or too weak.");
    }

    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "1d",
        issuer: "asces-africa",
        audience: "asces-africa-users",
        algorithm: "HS256",
      }
    );

    // UPDATE LAST LOGIN

    user.lastLoginAt = new Date();

    await user.save();

    // SET SECURE COOKIE

    setAuthCookie(res, token);

    // RESET SUCCESSFUL IP COUNTER

    await loginLimiter.delete(req.ip);

    return res.status(200).json({
      error: false,
      code: "LOGIN_SUCCESS",
      user: sanitizeUser(user),
      message: `Welcome to ASCES Africa, ${user.firstName}!`,
      mustChangePassword: Boolean(user.mustChangePassword),
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      error: true,
      code: "LOGIN_SERVER_ERROR",
      field: null,
      message: "Login failed. Please try again.",
    });
  }
});

router.post("/logout", (req, res) => {
  const isProduction = process.env.NODE_ENV === "production";
  res.clearCookie("auth_token", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  });
  return res.json({ error: false, message: "You have signed out." });
});

router.get("/me", verifyToken, async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({
      error: true,
      message: "Please sign in to continue.",
    });
  }

  return res.json({ user: sanitizeUser(user) });
});

export default router;

