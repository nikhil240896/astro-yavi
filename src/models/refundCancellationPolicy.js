const mongoose = require("mongoose");

const refundCancellationPolicySchema = new mongoose.Schema({
  refundCancellationPolicy: {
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

const RefundCancellationPolicy = mongoose.model(
  "RefundCancellationPolicy",
  refundCancellationPolicySchema
);

module.exports = RefundCancellationPolicy;