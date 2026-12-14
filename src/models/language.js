const mongoose = require("mongoose");

const languageScheam = new mongoose.Schema({
  language: {
    type: Map,
    of: String,
    default: () => new Map(),

    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Language = mongoose.model("Language", languageScheam);
module.exports = Language;
