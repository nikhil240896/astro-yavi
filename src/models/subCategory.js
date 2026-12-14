const mongoose = require("mongoose");

const subCategorySchema = new mongoose.Schema({
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    required: true,
  },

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

  badge: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  // Ek Mukhi, Panchamukhi, Navamukhi etc.
    tags: {
    type: Map,
    of: [String],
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

subCategorySchema.index({ category: 1 });

const SubCategory = mongoose.model("SubCategory", subCategorySchema);
module.exports = SubCategory;