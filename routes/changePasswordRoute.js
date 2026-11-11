import express from "express";
import bcryptjs from "bcryptjs";
import { User } from "../models/User.js";
import verifyToken from "../middleware/verifyToken.js";
import { loginRateLimiter } from "../middleware/loginRateLimiter.js";
import { sanitizeUser } from "../library/publicUser.js";

const router = express.Router();

router.post("/", verifyToken, loginRateLimiter, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        error: true,
        message: "Use a new password of at least 8 characters.",
      });
    }

    const user = await User.findById(req.user.sub).select("+passwordHash");
    if (!user || !user.isActive) {
      return res.status(401).json({ error: true, message: "Please sign in to continue." });
    }

    if (user.mustChangePassword) {
      return res.status(403).json({
        error: true,
        message: "Set your first password from the account setup page.",
      });
    }

    const matches = await bcryptjs.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({
        error: true,
        message: "The current password is incorrect.",
      });
    }

    const samePassword = await bcryptjs.compare(newPassword, user.passwordHash);
    if (samePassword) {
      return res.status(400).json({
        error: true,
        message: "Choose a password that is different from your current one.",
      });
    }

    user.passwordHash = await bcryptjs.hash(newPassword, 12);
    user.passwordChangedAt = new Date();
    await user.save();

    return res.json({
      error: false,
      message: "Your password has been updated.",
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Change password error:", error.message);
    return res.status(500).json({
      error: true,
      message: "The password could not be changed. Please try again.",
    });
  }
});

export default router;
