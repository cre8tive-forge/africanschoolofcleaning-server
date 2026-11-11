import express from "express";
import bcryptjs from "bcryptjs";
import { User } from "../models/User.js";
import verifyToken from "../middleware/verifyToken.js";
import { loginRateLimiter } from "../middleware/loginRateLimiter.js";
import { sanitizeUser } from "../library/publicUser.js";

const router = express.Router();

router.post("/", verifyToken, loginRateLimiter, async (req, res) => {
  try {
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");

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

    const user = await User.findById(req.user.sub).select("+passwordHash");
    if (!user || !user.isActive) {
      return res.status(401).json({ error: true, message: "Please sign in to continue." });
    }

    if (!user.mustChangePassword) {
      return res.status(403).json({
        error: true,
        message: "This account already has a password. Change it from settings.",
      });
    }

    const samePassword = await bcryptjs.compare(password, user.passwordHash);
    if (samePassword) {
      return res.status(400).json({
        error: true,
        message: "Choose a password that is different from the temporary one.",
      });
    }

    user.passwordHash = await bcryptjs.hash(password, 12);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    await user.save();

    return res.json({
      error: false,
      message: "Your password has been saved.",
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Set password error:", error.message);
    return res.status(500).json({
      error: true,
      message: "The password could not be saved. Please try again.",
    });
  }
});

export default router;
