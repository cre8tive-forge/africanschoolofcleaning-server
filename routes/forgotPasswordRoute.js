import express from "express";
import validator from "validator";
import { User } from "../models/User.js";
import { verifyRecaptcha } from "../utils/verifyRecaptcha.js";
import { generateToken, generateTokenExpiry, hashToken } from "../utils/token.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";
import { loginLimiter, loginRateLimiter } from "../middleware/loginRateLimiter.js";
import { clientOrigin, escapeHtml } from "../library/clientOrigin.js";

const router = express.Router();

router.post("/", loginRateLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const captchaToken = String(req.body?.captchaToken || "");

    if (!validator.isEmail(email) || email.length > 254) {
      return res.status(400).json({
        error: true,
        field: "email",
        message: "Enter the email address on your ASCES account.",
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

    const generic = {
      error: false,
      message: "If an ASCES account exists for that email, password reset instructions have been sent.",
    };

    const user = await User.findOne({ email });
    if (!user || !user.isActive) {
      await loginLimiter.delete(req.ip);
      return res.json(generic);
    }

    const rawToken = generateToken(32);
    user.resetTokenHash = hashToken(rawToken);
    user.resetTokenExpires = generateTokenExpiry(30);
    await user.save();

    const resetLink = `${clientOrigin()}/account/reset-password/${rawToken}`;

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Reset your ASCES password",
        template: `<div style="font-family:Arial,sans-serif;color:#1e293b;line-height:1.5">
          <p>Hello ${escapeHtml(user.firstName)},</p>
          <p>We received a request to reset the password for your ASCES Africa account.</p>
          <p><a href="${escapeHtml(resetLink)}">Choose a new password</a></p>
          <p>This link expires in 30 minutes. If you did not ask for this, you can ignore the email.</p>
        </div>`,
      });
    } catch (error) {
      console.error("Password reset email failed:", error.message);
      user.resetTokenHash = "";
      user.resetTokenExpires = null;
      await user.save();
      return res.status(503).json({
        error: true,
        message: "The reset email could not be sent. Please try again shortly.",
      });
    }

    await loginLimiter.delete(req.ip);
    return res.json(generic);
  } catch (error) {
    console.error("Forgot password error:", error.message);
    return res.status(500).json({
      error: true,
      message: "The reset request could not be completed. Please try again.",
    });
  }
});

export default router;
