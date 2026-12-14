const mongoose = require("mongoose");

const pricingManagementSchema = new mongoose.Schema({
  pricingManagement: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  type: {
    type: String,
    enum: ["user", "astrologer"],
    required: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const PricingManagement = mongoose.model(
  "PricingManagement",
  pricingManagementSchema,
);

module.exports = PricingManagement;
