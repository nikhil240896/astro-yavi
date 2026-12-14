const mongoose = require("mongoose");

const chatSessionForWhatsappSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  astrologer: { type: mongoose.Schema.Types.ObjectId, ref: "Astrologer", required: true },
  chatRequestForWhatsapp: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatRequestForWhatsapp",
    required: true
  },
  type: { type: String }, // "whatsappChat"

  maxWaitingTime: { type: Number, default: 0 }, // In SECONDS (not minutes)
  initialMaxWaitingTime: { type: Number, default: 0 },
  totalActiveDuration: { type: Number, default: 0 }, // In SECONDS
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date },

  status: { type: String, enum: ["active", "paused", "ended"], default: "active" },

  // Pause tracking
  pauseEvents: [{
    pausedAt: { type: Date },
    resumedAt: { type: Date },
    durationPaused: { type: Number, default: 0 }, // In seconds
  }],

  // Free minutes
  isFree: { type: Boolean, default: false },
  freeMinutes: { type: Number, default: 0 },
  freeAmountAccrued: { type: Number, default: 0 },
  allowedWhatsappMinutes: { type: Number, default: 0 },
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Transaction",
  },

  appState: { type: String, default: "" },

  // Agora fields
  // channelName: { type: String, default: "" },
  // token: { type: String, default: "" },
  // uid: { type: String, default: "" },
  // userUid: { type: String, default: "" },
  // recordingUrl: { type: String, default: "" }
  createdAt: { type: Date, default: Date.now },
});

chatSessionForWhatsappSchema.virtual("startedAtIST").get(function () {
  return require("moment-timezone")(this.startedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatSessionForWhatsappSchema.virtual("endedAtIST").get(function () {
  return require("moment-timezone")(this.endedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatSessionForWhatsappSchema.virtual("suggestedProducts", {
  ref: "SuggestedProduct", // The model to reference
  localField: "_id", // Field in ChatSession
  foreignField: "chatSession", // Field in SuggestedProduct
  justOne: true, // Each chat session has one SuggestedProduct document
});

chatSessionForWhatsappSchema.set("toJSON", { virtuals: true });
chatSessionForWhatsappSchema.set("toObject", { virtuals: true });

const ChatSessionForWhatsapp = mongoose.model("ChatSessionForWhatsapp", chatSessionForWhatsappSchema);
module.exports = ChatSessionForWhatsapp;