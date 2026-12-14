const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "senderModel",
  },
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "recipientModel",
  },
  senderModel: { type: String, required: true, enum: ["User", "Astrologer"] },
  recipientModel: {
    type: String,
    required: true,
    enum: ["User", "Astrologer"],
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
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
    // required: true,
  },
  chatSessionForWhatsapp: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSessionForWhatsapp",
  },
  sessionType: {
    type: String,
    enum: ["inApp", "whatsapp"],
    default: "inApp"
  }
});

messageSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.timestamp)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

messageSchema.set("toJSON", { virtuals: true });

const Message = mongoose.model("Message", messageSchema);
module.exports = Message;