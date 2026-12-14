const mongoose = require("mongoose");

const poojaCategorySchema = new mongoose.Schema({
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

const PoojaCategory = mongoose.model("PoojaCategory", poojaCategorySchema);

module.exports = PoojaCategory;