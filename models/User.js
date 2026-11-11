
import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
    index: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  firebaseUid: {
    type: String,
    unique: true,
    sparse: true,
    index: true,
  },
  role: {
    type: String,
    enum: ['STUDENT', 'INSTRUCTOR', 'ADMIN', 'SUPPORT', 'CONTENT_MANAGER', 'SUPER_ADMIN'],
    default: 'STUDENT',
    index: true,
  },
  permissions: {
    type: [String],
    default: [],
  },
  studentId: {
    type: String,
    unique: true,
    sparse: true,
    index: true,
  },
  avatarUrl: {
    type: String,
    default: '',
  },
  emailVerifiedAt: {
    type: Date,
    default: null,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  lastLoginAt: {
    type: Date,
    default: null,
  },
  passwordChangedAt: {
    type: Date,
    default: null,
  },
  mustChangePassword: {
    type: Boolean,
    default: false,
  },
  resetTokenHash: {
    type: String,
    default: "",
    select: false,
  },
  resetTokenExpires: {
    type: Date,
    default: null,
  },
  whatsapp: {
    type: String,
    default: "",
    maxlength: 20,
  },
  location: {
    type: String,
    default: "",
    maxlength: 120,
  },
  address: {
    type: String,
    default: "",
    maxlength: 240,
  },
  city: {
    type: String,
    default: "",
    maxlength: 80,
  },
  country: {
    type: String,
    default: "",
    maxlength: 80,
  },
  occupation: {
    type: String,
    default: "",
    maxlength: 120,
  },
  gender: {
    type: String,
    default: "",
    maxlength: 40,
  },
  dateOfBirth: {
    type: Date,
    default: null,
  },
  referralSource: {
    type: String,
    default: "",
    maxlength: 80,
  },
  termsAcceptedAt: {
    type: Date,
    default: null,
  },
  profileCompleted: {
    type: Boolean,
    default: true,
  },
}, schemaOptions);

userSchema.set('toJSON', {
  virtuals: true,
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});
export const User = mongoose.models.User || mongoose.model("User", userSchema);
