const mongoose = require("mongoose");

const poojaSupportMessageSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  poojaTransaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaTransaction",
    required: true,
  },
  sentBy: {
    type: String,
    enum: ["user", "astrologer"],
    required: true,
  },
  message: {
    type: String,
    required: true,
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

poojaSupportMessageSchema.index({ user: 1, astrologer: 1, createdAt: 1 });

const PoojaSupportMessage = mongoose.model(
  "PoojaSupportMessage",
  poojaSupportMessageSchema,
);
module.exports = PoojaSupportMessage;