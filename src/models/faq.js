const mongoose = require("mongoose");

const faqSchema = new mongoose.Schema({
  question: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },
  answer: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },
  priority: {
    type: Number,
    default: 1,
  },
  type: {
    type: String,
    enum: ["user", "astrologer"],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Faq = mongoose.model("Faq", faqSchema);
module.exports = Faq;
