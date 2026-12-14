const mongoose = require("mongoose");

const reportAstrologerSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
    index: true,
  },

  reason: {
    type: String,
    required: true,
    trim: true,
  },

  image: {
    type: String,
    default: null,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const ReportAstrologer = mongoose.model("ReportAstrologer", reportAstrologerSchema);
module.exports = ReportAstrologer;