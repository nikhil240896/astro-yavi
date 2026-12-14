const mongoose = require("mongoose");

const astrologerReassignmentRequestSchema = new mongoose.Schema({
  poojaTransaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaTransaction",
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
  },
  poojaDate: {
    type: Date,
    required: true,
  },
  poojaStartTime: {
    type: String,
    required: true,
  },
  poojaEndTime: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const AstrologerReassignmentRequest = mongoose.model(
  "AstrologerReassignmentRequest",
  astrologerReassignmentRequestSchema,
);

module.exports = AstrologerReassignmentRequest;