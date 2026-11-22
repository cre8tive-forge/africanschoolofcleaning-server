import mongoose from "mongoose";

const consultationSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    whatsappNumber: {
      type: String,
      required: true,
      trim: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    country: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
    },
    yearsOperational: {
      type: String,
      required: true,
    },
    teamSize: {
      type: String,
      default: "",
    },
    businessStage: {
      type: String,
      required: true,
    },
    services: {
      type: [String],
      required: true,
      validate: {
        validator: (value) => value.length > 0,
        message: "Select at least one cleaning service.",
      },
    },
    businessProgress: {
      type: String,
      trim: true,
      default: "",
      maxlength: 4000,
    },
    mainChallenges: {
      type: String,
      required: true,
      trim: true,
    },
    desiredOutcome: {
      type: String,
      trim: true,
      default: "",
    },
    supportAreas: {
      type: [String],
      required: true,
      validate: {
        validator: (value) => value.length > 0,
        message: "Select at least one support area.",
      },
    },
    sessionMode: {
      type: String,
      required: true,
    },
    travelRequired: {
      type: String,
      required: true,
    },
    facebook: { type: String, trim: true, default: "" },
    instagram: { type: String, trim: true, default: "" },
    tiktok: { type: String, trim: true, default: "" },
    linkedin: { type: String, trim: true, default: "" },
    website: { type: String, trim: true, default: "" },
    consultationFee: {
      type: Number,
      default: 500000,
    },
    currency: {
      type: String,
      default: "NGN",
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "paid", "refunded"],
      default: "unpaid",
    },
    paymentReference: {
      type: String,
      trim: true,
      index: true,
    },
    gateway: {
      type: String,
      trim: true,
      default: "",
    },
    calendlyEventUri: {
      type: String,
      trim: true,
    },
    calendlyInviteeUri: {
      type: String,
      trim: true,
    },
    scheduledStartTime: {
      type: Date,
      default: null,
    },
    scheduledEndTime: {
      type: Date,
      default: null,
    },
    inviteeTimezone: {
      type: String,
      default: "",
    },
    bookingStatus: {
      type: String,
      enum: ["pending", "scheduled", "cancelled", "rescheduled"],
      default: "pending",
    },
    status: {
      type: String,
      enum: ["awaiting-payment", "new", "contacted", "in-progress", "completed", "cancelled"],
      default: "new",
    },
  },
  {
    timestamps: true,
  },
);

consultationSchema.index({ email: 1 });
consultationSchema.index({ calendlyInviteeUri: 1 }, { sparse: true });

const Consultation = mongoose.model("Consultation", consultationSchema);

export default Consultation;
