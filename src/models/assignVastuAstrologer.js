const mongoose = require("mongoose");

const assignVastuAstrologerSchema = new mongoose.Schema({
  vastu: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "VhirguVastu",
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  requestOnlinePrice: {
    type: Number,
    default: 0,
  },
  requestOfflinePrice: {
    type: Number,
    default: 0,
  },
  assignOnlinePrice: {
    type: Number,
    default: 0,
  },
  assignOfflinePrice: {
    type: Number,
    default: 0,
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

const AssignVastuAstrologer = mongoose.model(
  "AssignVastuAstrologer",
  assignVastuAstrologerSchema,
);

module.exports = AssignVastuAstrologer;