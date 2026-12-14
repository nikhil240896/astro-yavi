const mongoose = require("mongoose");

const virtualTempleCategorySchema = new mongoose.Schema(
  {
    name: {
      type: Map,
      of: String,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
);

const VirtualTempleCategory = mongoose.model(
  "VirtualTempleCategory",
  virtualTempleCategorySchema
);

module.exports = VirtualTempleCategory;