const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    gender: {
      type: String,
      enum: ["male", "female", "other"],
      required: true,
    },
    day: { type: Number, required: true },
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    hour: { type: Number, default: 0 },
    min: { type: Number, default: 0 },
    sec: { type: Number, default: 0 },
    place: { type: String, required: true, trim: true },
    lat: { type: Number, required: true },
    lon: { type: Number, required: true },
    tzone: { type: Number, default: 5.5 },
  },
  { _id: false }
);

const reportPackageTransactionSchema = new mongoose.Schema({
  transactionId: { type: String, default: "" },
  orderId: { type: String, default: "" },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  reportCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportCategory",
    required: true,
  },
  reportPackage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportPackage",
    required: true,
  },
  reportPackageVariant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportPackageVariant",
    required: true,
  },
  // Sirf vedic_numerology_v2 / western_reports_v2 ke liye
  reportSubType: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportSubType",
    default: null,
  },
  // 1 member for normal reports, 2 for match making / natal couple
  members: {
    type: [memberSchema],
    validate: {
      validator: (v) => Array.isArray(v) && v.length >= 1 && v.length <= 2,
      message: "members must contain 1 or 2 entries",
    },
    required: true,
  },
  // PDF language
  lan: { type: String, enum: ["en", "hi"], default: "en" },
  PaymentMethod: {
    type: String,
    enum: ["online", "cod"],
    default: "online",
    required: true,
  },
  amount: { type: Number, required: true },   // without GST
  gstAmount: { type: Number, default: 0 },
  currency: { type: String, default: "INR" },
  // ─── Report generation tracking ───
  reportStatus: {
    type: String,
    enum: ["pending", "processing", "generated", "failed"],
    default: "pending",
  },
  reportUrl: { type: String, default: "" },      // Divine API se aaya PDF link
  reportError: { type: String, default: "" },
  reportGeneratedAt: { type: Date },
  reportAttempts: { type: Number, default: 0 },
  isSettled: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ["pending", "success", "failed"],
    default: "pending",
  },
  createdAt: { type: Date, default: Date.now },
});

reportPackageTransactionSchema.index({ orderId: 1 });
reportPackageTransactionSchema.index({ user: 1, createdAt: -1 });

const ReportPackageTransaction = mongoose.model(
  "ReportPackageTransaction",
  reportPackageTransactionSchema
);

module.exports = ReportPackageTransaction;