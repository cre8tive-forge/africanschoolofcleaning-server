import express from "express";
import { User } from "../models/User.js";
import verifyToken from "../middleware/verifyToken.js";
import { sanitizeUser } from "../library/publicUser.js";

const router = express.Router();

router.patch("/photo", verifyToken, async (req, res) => {
  const avatarUrl = String(req.body?.avatarUrl || "");
  if (!avatarUrl.startsWith("data:image/jpeg;base64,") || avatarUrl.length > 80000) {
    return res.status(400).json({
      error: true,
      message: "Upload a clear JPEG photograph. A smaller image is easier to save.",
    });
  }

  const user = await User.findById(req.user.sub);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: true, message: "Please sign in to continue." });
  }

  user.avatarUrl = avatarUrl;
  await user.save();
  return res.json({
    error: false,
    message: "Your photograph has been saved.",
    user: sanitizeUser(user),
  });
});

export default router;
