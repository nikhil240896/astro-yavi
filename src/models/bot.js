const mongoose = require("mongoose");

const botSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  about: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  profileImage: { type: String, default: "" },

  speciality: [{ type: mongoose.Schema.Types.ObjectId, ref: "BotSpeciality" }],

  isNew: { type: Boolean, default: false }, // "New" tag on card
  isLive: { type: Boolean, default: true }, // 24*7 Available

  status: {
    type: String,
    enum: ["online", "offline"],
    default: "online",
  },
  isBusy: { type: Boolean, default: false },

  services: {
    chat: { type: Boolean, default: true },
    voice: { type: Boolean, default: true },
  },

  pricing: {
    chat: { type: Number, default: 15 },
    chatStrike: { type: Number, default: 30 }, // shown as strikethrough
    voice: { type: Number, default: 20 },
    voiceStrike: { type: Number, default: 30 },
  },

  priority: { type: Number, default: 100 },

  ratingCount: { type: Number, default: 0 },
  ratingAverage: { type: Number, default: 0 },

  isDeleted: { type: Boolean, default: false },

  createdAt: { type: Date, default: Date.now },
  updatedAt: Date,
});

botSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const Bot = mongoose.model("Bot", botSchema);
module.exports = Bot;