const mongoose = require("mongoose");

const consultationSupportSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
  },
  consultationBooking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ConsultationBooking",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});
const ConsultationSupport = mongoose.model(
  "ConsultationSupport",
  consultationSupportSchema,
);
module.exports = ConsultationSupport;
