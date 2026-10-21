import express from "express";
import jwt from "jsonwebtoken";
import bcryptjs from "bcryptjs";
import admin from "firebase-admin";

import { User } from "../models/User.js";
import { LoginCode } from "../models/LoginCode.js";
import { Timestamp } from "../models/Timestamp.js";

import { generateLoginCode, getLoginCodeExpiry } from "../utils/loginCode.js";
import { generateTemporaryPassword } from "../utils/temporaryPassword.js";
import {
  generateToken,
  generateTokenExpiry,
  hashToken,
} from "../utils/token.js";

import { getFrontendUrl } from "../utils/frontendUrl.js";

import {
  welcomeMail,
  accountCreatedMail,
  setPasswordMail,
  loginCodeMail,
  passwordResetMail,
  passwordChangedMail,
} from "../config/emailTemplates.js";
import { verifyRecaptcha } from "../utils/verifyRecaptcha.js";
import { sendTemplateEmail } from "../utils/sendEmail.js";

const router = express.Router();

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    }),
  });
}

const createAuthToken = (payload) => {
  const payloadObject = payload.toObject();
  delete payloadObject._id;
  const user = {
    id: payload._id,
    ...payloadObject,
  };
  return jwt.sign(user, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });
};

const setAuthCookie = (res, token) => {
  return res.cookie("auth_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
    maxAge: 24 * 60 * 60 * 1000,
  });
};

const sanitizeUser = (user) => {
  const userObj = user.toObject ? user.toObject() : { ...user };

  delete userObj.password;
  delete userObj.resetToken;
  delete userObj.resetTokenExpires;

  return userObj;
};

const updateUserTimestamp = async () => {
  await Timestamp.updateOne(
    { type: "user" },
    { $set: { updatedAt: new Date() } },
    { upsert: true },
  );
};

router.get("/verifyUser", async (req, res) => {
  try {
    const token = req.cookies.auth_token;

    if (!token) {
      return res.status(401).json({
        error: true,
        message: "Not logged in",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(404).json({
        error: true,
        message: "User not found",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: true,
        message:
          user.status === "suspended"
            ? "Your account has been suspended."
            : "Your account has been banned.",
      });
    }

    return res.status(200).json({
      error: false,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return res.status(401).json({
      error: true,
      message: "Invalid or expired token",
    });
  }
});

router.post("/signup", async (req, res) => {
  const { firstname, lastname, email, password, number } = req.body;

  if (!firstname || !email || !password) {
    return res.status(400).json({
      error: true,
      message: "First name, email and password are required",
    });
  }
  if (password.length < 8) {
    return res.status(400).json({
      error: true,
      message: "Password must be at least 8 characters",
    });
  }
  try {
    const normalizedEmail = email.toLowerCase().trim();
    const emailExists = await User.findOne({
      email: normalizedEmail,
    });
    if (emailExists) {
      return res.status(409).json({
        error: true,
        message: "This email address already exists",
      });
    }
    const hashedPassword = await bcryptjs.hash(password, 12);
    const user = await User.create({
      firstname: firstname.trim(),
      lastname: lastname?.trim() || "",
      email: normalizedEmail,
      number: number?.trim() || "",
      password: hashedPassword,
      authProvider: "local",
      status: "active",
      isEmailVerified: false,
    });

    await updateUserTimestamp();

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Welcome to Nishwa Scents",
        template: welcomeMail,
        variables: {
          FIRSTNAME: user.firstname,
          LASTNAME: user.lastname,
          EMAIL: user.email,
          LOGO_URL: process.env.LOGO_URL,
          BANNER_URL: `${getFrontendUrl()}/welcomeBanner.webp`,
          ACCOUNT_URL: `${getFrontendUrl()}`,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Welcome email failed:",
        emailError.response?.data || emailError.message,
      );
    }
    return res.status(201).json({
      error: false,
      user: sanitizeUser(user),
      message: `Welcome to ${process.env.COMPANY_NAME}, ${user.firstname}!`,
    });
  } catch (error) {
    console.error("Signup error:", error);

    return res.status(500).json({
      error: true,
      message: "Unable to create your account. Please try again",
    });
  }
});

router.post("/google/signup", async (req, res) => {
  const { token, captchaToken } = req.body;
  const captchaValid = await verifyRecaptcha(captchaToken);

  if (!captchaValid) {
    return res.status(401).json({
      error: true,
      message: "Recaptcha verification failed. Please try again",
    });
  }

  if (!token) {
    return res.status(400).json({
      error: true,
      message: "Google authentication token is required",
    });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);

    const { email, name, email_verified } = decoded;

    if (!email) {
      return res.status(400).json({
        error: true,
        message: "Unable to retrieve your Google email",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        error: true,
        message: "Account already exists. Proceed to login",
      });
    }

    const names = (name || "").trim().split(/\s+/);

    const firstname = names.shift() || "Customer";

    const lastname = names.join(" ");

    const user = await User.create({
      firstname,
      lastname,
      email: normalizedEmail,
      authProvider: "google",
      isEmailVerified: email_verified !== false,
      status: "active",
    });

    await updateUserTimestamp();

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Welcome to Nishwa Scents",
        template: welcomeMail,
        variables: {
          FIRSTNAME: user.firstname,
          LASTNAME: user.lastname,
          EMAIL: user.email,
          LOGO_URL: process.env.LOGO_URL,
          BANNER_URL: `${getFrontendUrl()}/welcomeBanner.webp`,
          ACCOUNT_URL: `${getFrontendUrl()}`,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Welcome email failed:",
        emailError.response?.data || emailError.message,
      );
    }

    return res.status(201).json({
      error: false,
      message: `Welcome to Nishwa Scents, ${user.firstname}! Proceed to login`,
    });
  } catch (error) {
    console.error("Google signup error:", error);

    return res.status(500).json({
      error: true,
      message: "Unable to create your account. Please try again",
    });
  }
});

router.post("/login", async (req, res) => {
  const { email, password, captchaToken } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      error: true,
      message: "Email and password are required",
    });
  }
  // const captchaValid = await verifyRecaptcha(captchaToken);

  // if (!captchaValid) {
  //   return res.status(401).json({
  //     error: true,
  //     message: "Recaptcha verification failed. Please try again",
  //   });
  // }

  try {
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(401).json({
        error: true,
        message: "Account does not exist",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: true,
        message:
          user.status === "suspended"
            ? "Your account has been suspended."
            : "Your account has been banned.",
      });
    }

    if (!user.password) {
      return res.status(400).json({
        error: true,
        message:
          user.authProvider === "google"
            ? "This account was created with Google. Please sign in with Google."
            : "This account does not have a password. Please use the other available login methods.",
      });
    }

    const isMatch = await bcryptjs.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        error: true,
        message: "Invalid credentials",
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = createAuthToken(user);

    setAuthCookie(res, token);

    return res.status(200).json({
      error: false,
      user: sanitizeUser(user),
      message: `Welcome to Nishwa Scents, ${user.firstname}!`,
      mustChangePassword: user.mustChangePassword,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      error: true,
      message: "Login failed. Please try again.",
    });
  }
});

router.post("/google/login", async (req, res) => {
  const { token } = req.body;
  if (!token) {
    return res.status(400).json({
      error: true,
      message: "Google authentication token is required",
    });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);

    const { email } = decoded;

    if (!email) {
      return res.status(400).json({
        error: true,
        message: "Unable to retrieve your Google email",
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (!user) {
      return res.status(401).json({
        error: true,
        message: "Account not found. Please create an account first.",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: true,
        message:
          user.status === "suspended"
            ? "Your account has been suspended."
            : "Your account has been banned.",
      });
    }

    user.lastLoginAt = new Date();
    user.authProvider = "google";

    if (decoded.email_verified) {
      user.isEmailVerified = true;
    }

    await user.save();

    const jwtToken = createAuthToken(user);

    setAuthCookie(res, jwtToken);

    return res.status(200).json({
      error: false,
      token: jwtToken,
      user: sanitizeUser(user),
      message: `Welcome to Nishwa Scents, ${user.firstname}!`,
    });
  } catch (error) {
    console.error("Google login error:", error);

    return res.status(500).json({
      error: true,
      message: "Something went wrong. Please try again",
    });
  }
});

router.post("/login/code", async (req, res) => {
  const { email, captchaToken } = req.body;

  // const captchaValid = await verifyRecaptcha(captchaToken);

  // if (!captchaValid) {
  //   return res.status(401).json({
  //     error: true,
  //     message: "Recaptcha verification failed. Please try again",
  //   });
  // }
  if (!email) {
    return res.status(400).json({
      error: true,
      message: "Email is required",
    });
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(401).json({
        error: true,
        message: "Account not found",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: true,
        message:
          user.status === "suspended"
            ? "Your account has been suspended."
            : "Your account has been banned.",
      });
    }

    const code = generateLoginCode();
    const expiresAt = getLoginCodeExpiry(10);

    await LoginCode.findOneAndUpdate(
      { email: normalizedEmail },
      {
        email: normalizedEmail,
        code,
        expiresAt,
        used: false,
        attempts: 0,
      },
      {
        upsert: true,
        new: true,
      },
    );

    try {
      await sendTemplateEmail({
        to: normalizedEmail,
        subject: "Your Nishwa Scents login code",
        template: loginCodeMail,
        variables: {
          FIRSTNAME: user.firstname,
          LOGIN_CODE: code,
          LOGO_URL: process.env.LOGO_URL,
          ACCOUNT_URL: `${getFrontendUrl()}/account`,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Login code email failed:",
        emailError.response?.data || emailError.message,
      );

      await LoginCode.deleteOne({
        email: normalizedEmail,
      });

      return res.status(500).json({
        error: true,
        message: "Failed to send login code.",
      });
    }

    return res.status(200).json({
      error: false,
      message: "Login code sent to email.",
    });
  } catch (error) {
    console.error("Login code error:", error);

    return res.status(500).json({
      error: true,
      message: "Unable to send login code.",
    });
  }
});

router.post("/login/code/login", async (req, res) => {
  const { email, code, captchaToken } = req.body;

  // const captchaValid = await verifyRecaptcha(captchaToken);

  // if (!captchaValid) {
  //   return res.status(401).json({
  //     error: true,
  //     message: "Recaptcha verification failed. Please try again",
  //   });
  // }
  if (!email || !code) {
    return res.status(400).json({
      error: true,
      message: "Email and code are required.",
    });
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();

    const entry = await LoginCode.findOne({
      email: normalizedEmail,
    });

    if (!entry) {
      return res.status(400).json({
        error: true,
        message: "Invalid code",
      });
    }

    if (entry.used) {
      await LoginCode.deleteOne({
        _id: entry._id,
      });

      return res.status(400).json({
        error: true,
        message: "This code has already been used.",
      });
    }

    if (new Date(entry.expiresAt) < new Date()) {
      await LoginCode.deleteOne({
        _id: entry._id,
      });

      return res.status(400).json({
        error: true,
        message: "Code has expired.",
      });
    }

    if (String(code) !== String(entry.code)) {
      entry.attempts += 1;

      if (entry.attempts >= 5) {
        await LoginCode.deleteOne({
          _id: entry._id,
        });

        return res.status(400).json({
          error: true,
          message: "Too many incorrect attempts. Request a new code.",
        });
      }

      await entry.save();

      return res.status(400).json({
        error: true,
        message: "Invalid code",
      });
    }

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(401).json({
        error: true,
        message: "Account not found",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        error: true,
        message:
          user.status === "suspended"
            ? "Your account has been suspended."
            : "Your account has been banned.",
      });
    }

    entry.used = true;
    await entry.save();

    await LoginCode.deleteOne({
      _id: entry._id,
    });

    user.lastLoginAt = new Date();
    await user.save();

    const token = createAuthToken(user);

    setAuthCookie(res, token);

    return res.status(200).json({
      error: false,
      user: sanitizeUser(user),
      message: `Welcome ${user.firstname}! Redirecting...`,
      mustChangePassword: user.mustChangePassword,
    });
  } catch (error) {
    console.error("Code login error:", error);

    return res.status(500).json({
      error: true,
      message: "Something went wrong",
    });
  }
});

router.post("/forgot-password", async (req, res) => {
  const { email, captchaToken } = req.body;
  const captchaValid = await verifyRecaptcha(captchaToken);

  if (!captchaValid) {
    return res.status(401).json({
      error: true,
      message: "Recaptcha verification failed. Please try again",
    });
  }
  if (!email) {
    return res.status(400).json({
      error: true,
      message: "Email is required",
    });
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(404).json({
        error: true,
        message: "We couldn't find a user with that email address.",
      });
    }

    const rawToken = generateToken(32);
    const tokenHash = hashToken(rawToken);

    user.resetToken = tokenHash;
    user.resetTokenExpires = generateTokenExpiry(15);

    await user.save();

    const resetLink = `${getFrontendUrl()}/auth/reset-password/${rawToken}`;

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Reset your Nishwa Scents password",
        template: passwordResetMail,
        variables: {
          FIRSTNAME: user.firstname,
          RESET_LINK: resetLink,
          LOGO_URL: process.env.LOGO_URL,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Password reset email failed:",
        emailError.response?.data || emailError.message,
      );

      user.resetToken = undefined;
      user.resetTokenExpires = undefined;

      await user.save();

      return res.status(500).json({
        error: true,
        message: "Unable to send password reset email.",
      });
    }

    return res.status(200).json({
      error: false,
      message: "Reset link sent successfully",
    });
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      error: true,
      message: "Unable to process request",
    });
  }
});

router.get("/verify-reset-token/:token", async (req, res) => {
  const { token } = req.params;

  try {
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      resetToken: tokenHash,
      resetTokenExpires: {
        $gt: new Date(),
      },
    });

    if (!user) {
      return res.status(400).json({
        error: true,
        message: "Invalid or expired token",
      });
    }

    return res.status(200).json({
      error: false,
      email: user.email,
      token,
    });
  } catch (error) {
    console.error("Verify reset token error:", error);

    return res.status(400).json({
      error: true,
      message: "Invalid or expired token",
    });
  }
});

router.post("/reset-password", async (req, res) => {
  const { password, confirmPassword, token } = req.body;

  if (!password || !confirmPassword || !token) {
    return res.status(400).json({
      error: true,
      message: "Password fields and reset token are required",
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      error: true,
      message: "Passwords do not match",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      error: true,
      message: "Password must be at least 8 characters",
    });
  }

  try {
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      resetToken: tokenHash,
      resetTokenExpires: {
        $gt: new Date(),
      },
    });

    if (!user) {
      return res.status(400).json({
        error: true,
        message: "Invalid or expired token",
      });
    }

    if (user.password) {
      const samePassword = await bcryptjs.compare(password, user.password);

      if (samePassword) {
        return res.status(400).json({
          error: true,
          message: "New password must be different from current password",
        });
      }
    }

    user.password = await bcryptjs.hash(password, 12);

    user.authProvider = "local";
    user.mustChangePassword = false;
    user.resetToken = undefined;
    user.resetTokenExpires = undefined;

    await user.save();

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Password Changed Successfully",
        template: passwordChangedMail,
        variables: {
          CUSTOMER_NAME:
            `${user.firstname || ""} ${user.lastname || ""}`.trim() ||
            "Customer",
          CHANGE_DATE: new Date().toLocaleDateString("en-NG", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
          ACCOUNT_URL: `${getFrontendUrl()}/account`,
          LOGO_URL: process.env.LOGO_URL,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Password changed email failed:",
        emailError.response?.data || emailError.message,
      );
    }

    return res.status(200).json({
      error: false,
      message: "Password reset successful",
    });
  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(400).json({
      error: true,
      message: "Invalid or expired token",
    });
  }
});

router.post("/set-password", async (req, res) => {
  const { password, confirmPassword, token } = req.body;

  if (!password || !confirmPassword || !token) {
    return res.status(400).json({
      error: true,
      message: "Password fields and token are required",
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      error: true,
      message: "Passwords do not match",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      error: true,
      message: "Password must be at least 8 characters",
    });
  }

  try {
    const tokenHash = hashToken(token);

    const user = await User.findOne({
      resetToken: tokenHash,
      resetTokenExpires: {
        $gt: new Date(),
      },
    });

    if (!user) {
      return res.status(400).json({
        error: true,
        message: "Invalid or expired token",
      });
    }

    user.password = await bcryptjs.hash(password, 12);

    user.authProvider = "local";
    user.mustChangePassword = false;
    user.resetToken = undefined;
    user.resetTokenExpires = undefined;

    await user.save();

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Your Nishwa Scents password is ready",
        template: setPasswordMail,
        variables: {
          FIRSTNAME: user.firstname,
          ACCOUNT_URL: `${getFrontendUrl()}/account`,
          LOGO_URL: process.env.LOGO_URL,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          BANNER_URL: `${getFrontendUrl()}/welcomeBanner.webp`,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Set password email failed:",
        emailError.response?.data || emailError.message,
      );
    }

    return res.status(200).json({
      error: false,
      message: "Password set successfully",
    });
  } catch (error) {
    console.error("Set password error:", error);

    return res.status(400).json({
      error: true,
      message: "Unable to set password",
    });
  }
});

router.post("/checkout-account", async (req, res) => {
  const {
    firstname,
    lastname,
    email,
    number,
    address,
    apartment,
    state,
    city,
    orderNotes,
  } = req.body;

  if (!firstname || !email || !number || !address || !state || !city) {
    return res.status(400).json({
      error: true,
      message: "Please complete all required customer details.",
    });
  }

  try {
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        error: true,
        message:
          "An account already exists with this email address. Please log in to continue.",
      });
    }

    const temporaryPassword = generateTemporaryPassword();

    const hashedPassword = await bcryptjs.hash(temporaryPassword, 12);

    const resetToken = generateToken(32);

    const resetTokenHash = hashToken(resetToken);

    const user = await User.create({
      firstname: firstname.trim(),
      lastname: lastname?.trim() || "",
      email: normalizedEmail,
      number: number.trim(),
      password: hashedPassword,
      authProvider: "local",
      status: "active",
      mustChangePassword: true,
      addresses: [
        {
          label: "Home",
          firstname: firstname.trim(),
          lastname: lastname?.trim() || "",
          email: normalizedEmail,
          number: number.trim(),
          address: address.trim(),
          apartment: apartment?.trim() || "",
          state: state.trim(),
          city: city.trim(),
          country: "Nigeria",
          isDefault: true,
        },
      ],
      resetToken: resetTokenHash,
      resetTokenExpires: generateTokenExpiry(24 * 60),
    });

    await updateUserTimestamp();

    const setPasswordLink = `${getFrontendUrl()}/auth/set-password/${resetToken}`;

    try {
      await sendTemplateEmail({
        to: user.email,
        subject: "Welcome to Nishwa Scents",
        template: accountCreatedMail,
        variables: {
          FIRSTNAME: user.firstname,
          LASTNAME: user.lastname,
          EMAIL: user.email,
          TEMPORARY_PASSWORD: temporaryPassword,
          SET_PASSWORD_LINK: setPasswordLink,
          LOGO_URL: process.env.LOGO_URL,
          SUPPORT_EMAIL: process.env.COMPANY_MAIL,
          YEAR: new Date().getFullYear(),
        },
      });
    } catch (emailError) {
      console.error(
        "Checkout account email failed:",
        emailError.response?.data || emailError.message,
      );
    }

    return res.status(201).json({
      error: false,
      user: sanitizeUser(user),
      message:
        "Your account has been created. Your temporary password and password setup link have been sent to your email.",
    });
  } catch (error) {
    console.error("Checkout account error:", error);

    return res.status(500).json({
      error: true,
      message: "Unable to create your account. Please try again.",
    });
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie("auth_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
  });

  return res.status(200).json({
    error: false,
    message: "Logged out successfully",
  });
});

export default router;
