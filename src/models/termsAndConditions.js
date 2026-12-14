const mongoose = require("mongoose");

const termsAndConditionsSchema = new mongoose.Schema({
  termsAndConditions: {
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

const TermsAndConditions = mongoose.model(
  "TermsAndConditions",
  termsAndConditionsSchema
);

module.exports = TermsAndConditions;