const mongoose = require("mongoose");

const tarrotCategorySchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  priority: {
    type: Number,
    default: 1,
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

const TarrotCategory = mongoose.model("TarrotCategory", tarrotCategorySchema);

module.exports = TarrotCategory;
