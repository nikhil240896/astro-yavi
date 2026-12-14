const mongoose = require("mongoose");

const aboutUsSchema = new mongoose.Schema({
  aboutUs: {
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

const AboutUs = mongoose.model("AboutUs", aboutUsSchema);
module.exports = AboutUs;