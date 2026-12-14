  const mongoose = require("mongoose");

  const reikiHealingSchema = new mongoose.Schema({
    // ─── Translatable fields ───
    name: {
      type: Map,
      of: String,
      default: () => new Map(),
    },
    subTittle: {
      type: Map,
      of: String,
      default: () => new Map(),
    },
    benefits: {
      type: Map,
      of: [String], // Map<lang, Array<String>>
      default: () => new Map(),
    },
    gst: {
      type: Number,
      default: 18,
    },
    description: {
      type: Map,
      of: String,
      default: () => new Map(),
    },

    thumbImage: {
      type: String,
      required: true,
    },

    image: [String],

    priority: {
      type: Number,
    },

    price: {
      type: Number,
      required: true,
    },
    sellPrice: {
      type: Number,
      required: true,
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

  const ReikiHealing = mongoose.model("ReikiHealing", reikiHealingSchema);
  module.exports = ReikiHealing;
