const mongoose = require("mongoose");

const botSessionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  bot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Bot",
    required: true,
  },

  // Bot interaction can only be chat or voice
  type: {
    type: String,
    enum: ["botChat", "botVoice"],
    default: "botChat",
  },

  // Timing fields - store in SECONDS
  maxWaitingTime: {
    type: Number,
    default: 0,
  },

  initialMaxWaitingTime: {
    type: Number,
    default: 0,
  },

  totalActiveDuration: {
    type: Number,
    default: 0,
  },

  startedAt: {
    type: Date,
    default: Date.now,
  },

  endedAt: {
    type: Date,
  },

  status: {
    type: String,
    enum: ["active", "paused", "ended"],
    default: "active",
  },

  // Pause tracking
  pauseEvents: [{
    pausedAt: { type: Date },
    resumedAt: { type: Date },
    durationPaused: { type: Number, default: 0 }, // In seconds
  }],

  // Free session
  isFree: {
    type: Boolean,
    default: false,
  },

  freeMinutes: {
    type: Number,
    default: 0,
  },

  freeAmountAccrued: {
    type: Number,
    default: 0,
  },

  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Transaction",
  },
}, {
  timestamps: true,
});

// IST virtual
botSessionSchema.virtual("startedAtIST").get(function () {
  return require("moment-timezone")(this.startedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

botSessionSchema.virtual("endedAtIST").get(function () {
  if (!this.endedAt) return null;

  return require("moment-timezone")(this.endedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

botSessionSchema.virtual("createdAtIST").get(function () {
  if (!this.createdAt) return null;

  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

botSessionSchema.virtual("updatedAtIST").get(function () {
  if (!this.updatedAt) return null;

  return require("moment-timezone")(this.updatedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

// Include virtuals in JSON/Object
botSessionSchema.set("toJSON", { virtuals: true });
botSessionSchema.set("toObject", { virtuals: true });

const BotSession = mongoose.model("BotSession", botSessionSchema);
module.exports = BotSession;
