import mongoose from "mongoose";

const siteSettingSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      default: "Nishwa Scents",
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
    },

    phones: [
      {
        type: String,
        trim: true,
      },
    ],

    website: {
      type: String,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
    },

    logo: {
      url: {
        type: String,
      },

      public_id: {
        type: String,
      },
    },

    favicon: {
      url: {
        type: String,
      },

      public_id: {
        type: String,
      },
    },

    socialLinks: {
      facebook: {
        type: String,
        trim: true,
      },

      instagram: {
        type: String,
        trim: true,
      },
      snapchat: {
        type: String,
        trim: true,
      },

      tiktok: {
        type: String,
        trim: true,
      },

      twitter: {
        type: String,
        trim: true,
      },

      whatsapp: {
        type: String,
        trim: true,
      },
    },

    marqueeMessages: [
      {
        type: String,
        trim: true,
      },
    ],

    maintenanceMode: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "site_settings",
  },
);

export const SiteSetting =
  mongoose.models.SiteSetting ||
  mongoose.model("SiteSetting", siteSettingSchema);