import express from "express";
import { User } from "../models/User.js";

const router = express.Router();

router.get("/:studentId", async (req, res) => {
  const studentId = String(req.params.studentId || "").trim().slice(0, 40);
  if (!studentId) {
    return res.status(400).json({ error: true, message: "Enter a student ID." });
  }

  const user = await User.findOne({ studentId, role: "STUDENT", isActive: true }).select(
    "firstName lastName studentId avatarUrl",
  );

  if (!user) {
    return res.status(404).json({
      error: true,
      message: "This student ID could not be verified.",
    });
  }

  return res.json({
    error: false,
    student: {
      firstName: user.firstName,
      lastName: user.lastName,
      studentId: user.studentId,
      avatarUrl: user.avatarUrl || "",
    },
  });
});

export default router;
