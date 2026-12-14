const mongoose = require("mongoose");

const chatSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  astrologer: { type: mongoose.Schema.Types.ObjectId, ref: "Astrologer", required: true },
  chatRequest: { type: mongoose.Schema.Types.ObjectId, ref: "ChatRequest", required: true, unique: true },
  type: { type: String, enum: ["chat", "video", "voice"], default: "chat" },

  // *** TIMING FIELDS - Store in SECONDS ***
  maxWaitingTime: { type: Number, default: 0 }, // In SECONDS (not minutes)
  // ChatSession model – add to schema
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
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Transaction",
  },

  // Agora fields
  channelName: { type: String, default: "" },
  appState: { type: String, default: "" },
  token: { type: String, default: "" },
  uid: { type: String, default: "" },
  userUid: { type: String, default: "" },
  recordingUrl: { type: String, default: "" },
  calculationPrice:Number, // yai per minute price hoga jab session star hua to us time jo price tha
});

chatSessionSchema.virtual("startedAtIST").get(function () {
  return require("moment-timezone")(this.startedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatSessionSchema.virtual("endedAtIST").get(function () {
  return require("moment-timezone")(this.endedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatSessionSchema.virtual("suggestedProducts", {
  ref: "SuggestedProduct", // The model to reference
  localField: "_id", // Field in ChatSession
  foreignField: "chatSession", // Field in SuggestedProduct
  justOne: true, // Each chat session has one SuggestedProduct document
});
chatSessionSchema.set("toJSON", { virtuals: true });
chatSessionSchema.set("toObject", { virtuals: true });
chatSessionSchema.index(
  { chatRequest: 1, user: 1, astrologer: 1 },
  { unique: true }
);

const ChatSession = mongoose.model("ChatSession", chatSessionSchema);
module.exports = ChatSession;
