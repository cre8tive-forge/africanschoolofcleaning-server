import express from "express";
import bcryptjs from "bcryptjs";
import { User } from "../models/User.js";
import { verifyRecaptcha } from "../utils/verifyRecaptcha.js";
import { hashToken } from "../utils/token.js";
import { loginLimiter, loginRateLimiter } from "../middleware/loginRateLimiter.js";

const router = express.Router();

router.get("/verify/:token", loginRateLimiter, async (req, res) => {
  const token = String(req.params.token || "");
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(400).json({
      error: true,
      message: "This reset link is invalid or has expired.",
    });
  }

  const user = await User.findOne({
    resetTokenHash: hashToken(token),
    resetTokenExpires: { $gt: new Date() },
    isActive: true,
  }).select("email firstName");

  if (!user) {
    return res.status(400).json({
      error: true,
      message: "This reset link is invalid or has expired.",
    });
  }

  return res.json({ error: false, email: user.email });
});

router.post("/", loginRateLimiter, async (req, res) => {
  try {
    const token = String(req.body?.token || "");
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");
    const captchaToken = String(req.body?.captchaToken || "");

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({
        error: true,
        message: "This reset link is invalid or has expired.",
      });
    }

    if (!captchaToken || captchaToken.length > 4096) {
      return res.status(400).json({
        error: true,
        code: "CAPTCHA_REQUIRED",
        message: "Please complete the security verification.",
      });
    }

    const captchaValid = await verifyRecaptcha(captchaToken);
    if (!captchaValid) {
      return res.status(401).json({
        error: true,
        code: "CAPTCHA_FAILED",
        message: "Security verification failed. Please try again.",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        error: true,
        message: "Use a password of at least 8 characters.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        error: true,
        message: "The passwords do not match.",
      });
    }

    const user = await User.findOne({
      resetTokenHash: hashToken(token),
      resetTokenExpires: { $gt: new Date() },
      isActive: true,
    }).select("+passwordHash +resetTokenHash");

    if (!user) {
      return res.status(400).json({
        error: true,
        message: "This reset link is invalid or has expired.",
      });
    }

    const samePassword = await bcryptjs.compare(password, user.passwordHash);
    if (samePassword) {
      return res.status(400).json({
        error: true,
        message: "Choose a password that is different from your current one.",
      });
    }

    user.passwordHash = await bcryptjs.hash(password, 12);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.resetTokenHash = "";
    user.resetTokenExpires = null;
    await user.save();
    await loginLimiter.delete(req.ip);

    return res.json({
      error: false,
      message: "Your password has been reset. You can sign in with it now.",
    });
  } catch (error) {
    console.error("Reset password error:", error.message);
    return res.status(500).json({
      error: true,
      message: "The password could not be reset. Please try again.",
    });
  }
});

export default router;
