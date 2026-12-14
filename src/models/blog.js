const mongoose = require("mongoose");

const blogSchema = new mongoose.Schema({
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
    required: true,
  },
  duration: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  // ─── Non-translatable fields ───
  thumbImage: {
    type: String,
    required: true,
  },
  image: [String],

  status: {
    type: Boolean,
    default: true,
  },
  priority: Number,

  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: Date,
});

// Auto-update updatedAt
blogSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const Blog = mongoose.model("Blog", blogSchema);
module.exports = Blog;
