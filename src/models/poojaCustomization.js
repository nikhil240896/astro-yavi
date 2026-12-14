const mongoose = require("mongoose");

const poojaCustomizationSchema = new mongoose.Schema(
  {
    // ─── Translatable fields ───
    name: {
      type: Map,
      of: String,
      default: () => new Map(),
    },

    description: {
      type: Map,
      of: String,
      default: () => new Map(),
    },

    // ─── Media ───
    image: {
      type: String,
      required: true,
    },

    // ─── Pricing ───
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    // ─── Status ───

    status: {
      type: Boolean,
      default: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const PoojaCustomization = mongoose.model("PoojaCustomization", poojaCustomizationSchema);
module.exports = PoojaCustomization;