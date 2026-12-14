const mongoose = require("mongoose");

const ratingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5, // typical rating scale (1–5)
  },
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
  },
  poojaTransaction:{
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaTransaction",
  },
  selectedTags: {
    type: [String],
    default: [],
  },
  comment: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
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

const Rating = mongoose.model("Rating", ratingSchema);
module.exports = Rating;



