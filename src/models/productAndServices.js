const mongoose = require("mongoose");

const productAndServicesSchema = new mongoose.Schema({
  productAndServices: {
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

const ProductAndServices = mongoose.model(
  "ProductAndServices",
  productAndServicesSchema
);

module.exports = ProductAndServices;