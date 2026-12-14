const mongoose = require("mongoose");

const horoscopePlanSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  title: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  description: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  features: [
    {
      type: Map,
      of: String,
      default: () => new Map(),
    },
  ],

  // ─── Non-translatable fields ───
  duration: {
    type: Number, // example: 1, 12
    required: true,
  },

  durationUnit: {
    type: String,
    enum: ["day", "month", "year"],
    default: "day",
  },

  price: {
    type: Number,
    required: true,
  },

  gst: {
    type: Number,
    default: 18,
  },

  discountText: {
    type: String, // example: "Save 40%"
  },

  badge: {
    type: String, // example: "Best Value"
  },

  notifyType: {
    type: String,
    enum: ["whatsapp", "inApp"],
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

const HoroscopePlan = mongoose.model("HoroscopePlan", horoscopePlanSchema);
module.exports = HoroscopePlan;
