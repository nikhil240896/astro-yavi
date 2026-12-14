
const mongoose = require("mongoose");

const botRatingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
  }, // Optional for bots
  selectedTags: {
    type: [String],
    default: [],
  },
  comment: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  bot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Bot",
  },
  reply: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const BotRating = mongoose.model("BotRating", botRatingSchema);
module.exports = BotRating;
