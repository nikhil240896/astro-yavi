const mongoose = require("mongoose");

const spirtualSchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  skill: {
    type: Map,
    of: [String], // Map<langCode, Array<String>>
    default: () => new Map(),
  },
  image: {
    type: String,
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
  },
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
  },
  status: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Spirtual = new mongoose.model("Spirtual", spirtualSchema);

module.exports = Spirtual;
