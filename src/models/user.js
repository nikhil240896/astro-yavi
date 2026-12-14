// models/user.js
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  // ─────────────── Translatable fields ───────────────
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  city: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  placeOfBirth: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  // ─────────────── Non-translatable / single-value fields ───────────────
  email: { type: String, lowercase: true, trim: true, sparse: true, default: "" },
  mobile: { type: String, sparse: true },
  countryCode: { type: String, default: "+91" },
  otp: { type: String, select: false },
  otpExpiry: Date,
  profileImage: { type: String, default: "" },
  fcmToken: { type: String, default: "" },
  latitude: { type: String, default: "" },
  longitude: { type: String, default: "" },
  dob: Date,
  birthTime: { type: String, default: "" },
  gender: {
    type: String,
    enum: ["male", "female", "other"],
  },
  maritalStatus: {
    type: String,
    enum: ["single", "married", "divorced", "widowed", ""],
    default: "",
  },
  deviceId: { type: String, default: "" },
  deviceType: {
    type: String,
    enum: ["android", "ios", "web"],
    default: "android",
  },
  wallet: {
    balance: { type: Number, default: 0 },
    lockedBalance: { type: Number, default: 0 },
  },
  status: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },

  preferredLanguage: {
    type: String,
    default: "en",
    enum: ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"], 
  },

  isProfileComplete: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: Date,
});

userSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const User = mongoose.model("User", userSchema);
module.exports = User;