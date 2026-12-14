const mongoose = require("mongoose");

const supportMessageSchema = new mongoose.Schema({
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: "senderModel",
    required: false, // Changed to optional
  },
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    required: false,
    refPath: "recipientModel",
  },
  senderModel: {
    type: String,
    enum: ["User", "Admin", null], // Allow null for anonymous user messages
    required: false, // Changed to optional
  },
  recipientModel: {
    type: String,
    required: true,
    enum: ["User", "Admin"],
  },
  message: { type: String }, // Optional for media-only messages
  media: [
    {
      url: { type: String }, // URL or path to the media file
      type: {
        type: String,
        enum: ["image", "video", "pdf", "document", "csv", "other"],
      }, // Media type
      mimeType: { type: String }, // e.g., image/png, video/mp4
      fileName: { type: String }, // Original file name
      fileSize: { type: Number }, // File size in bytes
    },
  ], // Array to store multiple media files
  timestamp: { type: Date, default: Date.now },
  isRead: { type: Boolean, default: false },
  edited: { type: Boolean, default: false },
  deletedForSender: { type: Boolean, default: false },
  deletedForRecipient: { type: Boolean, default: false },
  deletedForEveryone: { type: Boolean, default: false },
});

supportMessageSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.timestamp)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

supportMessageSchema.set("toJSON", { virtuals: true });

const SupportMessage = mongoose.model("SupportMessage", supportMessageSchema);
module.exports = SupportMessage;
