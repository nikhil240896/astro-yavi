const mongoose = require("mongoose");

const astrologerUnavailabilitySchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
  },
  { timestamps: true },
);

const AstrologerUnavailability = mongoose.model(
  "AstrologerUnavailability",
  astrologerUnavailabilitySchema
);

module.exports = AstrologerUnavailability;