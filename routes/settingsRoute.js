import express from "express";
import { SiteSetting } from "../models/SiteSetting.js";
import { Timestamp } from "../models/Timestamp.js";
import verifyToken from "../middleware/verifyToken.js";
import {
  upload,
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../resources/multer.js";

const router = express.Router();

const isAdmin = (req, res, next) => {
  if (req.user?.role !== "Admin")
    return res
      .status(403)
      .json({ error: true, message: "Not authorized to access this route." });
  next();
};

router.get("/fetch", async (req, res) => {
  try {
    const settings = await SiteSetting.findOne().lean();
    res.status(200).json({ error: false, settings: settings || {} });
  } catch (err) {
    res
      .status(500)
      .json({ error: true, message: "Failed to fetch site settings." });
  }
});

router.put(
  "/update",
  verifyToken,
  isAdmin,
  upload.fields([{ name: "logo" }, { name: "favicon" }]),
  async (req, res) => {
    try {
      const {
        name,
        email,
        phones,
        website,
        mapLink,
        address,
        marqueeMessages,
        maintenanceMode,
        facebook,
        instagram,
        tiktok,
        snapchat,
        twitter,
        whatsapp,
        navlinks,
        categories,
        footerLinks,
      } = req.body;

      let settings = await SiteSetting.findOne();

      const parsedPhones = Array.isArray(phones)
        ? phones
        : phones
          ? [phones]
          : settings?.phones || [];
      const parsedMarquee = Array.isArray(marqueeMessages)
        ? marqueeMessages
        : marqueeMessages
          ? [marqueeMessages]
          : settings?.marqueeMessages || [];

      let logo = settings?.logo;
      if (req.files?.logo?.[0]) {
        if (settings?.logo?.public_id)
          await deleteFromCloudinary(settings.logo.public_id);
        logo = await uploadToCloudinary(req.files.logo[0].buffer, "site");
      }

      let favicon = settings?.favicon;
      if (req.files?.favicon?.[0]) {
        if (settings?.favicon?.public_id)
          await deleteFromCloudinary(settings.favicon.public_id);
        favicon = await uploadToCloudinary(req.files.favicon[0].buffer, "site");
      }

      const updates = {
        name: name || settings?.name || "Nishwa Scents",
        email,
        website,
        mapLink,
        address,
        phones: parsedPhones,
        marqueeMessages: parsedMarquee,
        maintenanceMode: maintenanceMode === "true" || maintenanceMode === true,
        logo,
        favicon,
        socialLinks: { facebook, instagram, tiktok,snapchat,twitter, whatsapp },
        navlinks: navlinks ? JSON.parse(navlinks) : settings?.navlinks || [],
        categories: categories
          ? JSON.parse(categories)
          : settings?.categories || [],
        footerLinks: footerLinks
          ? JSON.parse(footerLinks)
          : settings?.footerLinks || {},
      };

      settings = await SiteSetting.findOneAndUpdate({}, updates, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      });

      await Timestamp.updateMany(
        { type: { $in: ["settings"] } },
        { $set: { updatedAt: new Date() } },
      );

      res
        .status(200)
        .json({
          error: false,
          message: "Site settings updated successfully.",
          settings,
        });
    } catch (error) {
      console.error("Error updating site settings:", error);
      res
        .status(500)
        .json({
          error: true,
          message: "Unable to update site settings.",
          details: error.message,
        });
    }
  },
);

router.put("/maintenance", verifyToken, isAdmin, async (req, res) => {
  try {
    const { maintenanceMode } = req.body;
    const settings = await SiteSetting.findOneAndUpdate(
      {},
      { maintenanceMode: Boolean(maintenanceMode) },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await Timestamp.updateMany(
      { type: { $in: ["settings"] } },
      { $set: { updatedAt: new Date() } },
    );
    res.status(200).json({
      error: false,
      message: `Maintenance mode ${settings.maintenanceMode ? "enabled" : "disabled"}.`,
      settings,
    });
  } catch (err) {
    res.status(500).json({
      error: true,
      message: "Unable to update maintenance mode.",
      details: err.message,
    });
  }
});

export default router;
