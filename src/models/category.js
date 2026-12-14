const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  title: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  description: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  image: {
    type: String,
    default: "",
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

const Category = mongoose.model("Category", categorySchema);

module.exports = Category;