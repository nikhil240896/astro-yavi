const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  // Recipient of the notification
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "recipientModel", // Dynamic reference
  },
  recipientModel: {
    type: String,
    required: true,
    enum: ["User", "Astrologer"], // Either user or astrologer
  },

  // Sender (optional - system notifications won't have a sender)
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: "senderModel",
    default: null,
  },
  senderModel: {
    type: String,
    enum: ["User", "Astrologer"],
    default: null,
  },

  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },

  // Type of notification
  type: {
    type: String,
    required: true,
  },

  // Reference to the transaction (dynamic based on notificationType)
  referenceId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: "referenceModel",
    default: null,
  },
  referenceModel: {
    type: String,
    enum: ["ProductTransaction","VhirguVastuTransaction","ReportPackageTransaction","ReikiHealingTransaction", "PoojaTransaction", "GiftCard", "SuggestedProduct"],
    default: null,
  },

  // Quick data snapshot (so you don't need to populate every time)
  metadata: {
    productName: { type: String, default: null },
    poojaName:   { type: String, default: null },
    amount:      { type: Number, default: null },
    orderId:     { type: String, default: null },
  },

  isRead: {
    type: Boolean,
    default: false,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// ─── Indexes for fast queries ─────────────────────────────────────────────────
notificationSchema.index({ recipient: 1, isRead: 1 });       // Fetch unread fast
notificationSchema.index({ recipient: 1, createdAt: -1 });   // Latest first
notificationSchema.index({ referenceId: 1 });                 // Lookup by transaction


notificationSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

const Notification = mongoose.model("Notification", notificationSchema);
module.exports = Notification;