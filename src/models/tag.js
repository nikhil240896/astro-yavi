
const mongoose = require("mongoose");

const tagSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  // ─── Non-translatable fields ───
  logo: {
    type: String,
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

  updatedAt: Date,
});

// Auto-update updatedAt
tagSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const Tag = mongoose.model("Tag", tagSchema);
module.exports = Tag;
