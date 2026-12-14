const mongoose = require("mongoose");

const assignAstrologerSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
    required: true,
  },
  videoRecordPrice: {
    type: Number,
    default: 0,
  },

  videoRecordSellPrice: { type: Number, default: 0 },
  internationalVideoRecordPrice: {
    type: Number,
    default: 0,
  },
  internationalVideoRecordSellPrice: { type: Number, default: 0 },

  sankalpPrice: {
    type: Number,
    default: 0,
  },
  sankalpSellPrice: {
    type: Number,
    default: 0,
  },
  internationalSankalpPrice: {
    type: Number,
    default: 0,
  },
  internationalSankalpSellPrice: {
    type: Number,
    default: 0,
  },

  assignedAt: {
    type: Date,
    default: Date.now,
  },
});

const AssignAstrologer = mongoose.model("AssignAstrologer", assignAstrologerSchema);
module.exports = AssignAstrologer;