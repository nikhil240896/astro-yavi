const mongoose = require("mongoose");

const mandatoryUpdateSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ["user", "astrologer"],
    required: true,
    unique: true,
  },
  isSkipable: {
    type: Boolean,
    default: false,
  },
  androidVersion: {
    type: String,
    required: true,
  },
  androidCode: {
    type: Number,
    required: true,
  },
  iosVersion: {
    type: String,
    required: true,
  },
  iosCode: {
    type: Number,
    required: true,
  },
  playstoreURL: {
    type: String,
    required: true,
  },
  iosURL: {
    type: String,
    required: true,
  },
  releaseMessage: {
    type: String,
    required: true,
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

mandatoryUpdateSchema.pre("findOneAndUpdate", function (next) {
  this.set({ updatedAt: Date.now() });
  next();
});

const MandatoryUpdate = mongoose.model(
  "MandatoryUpdate",
  mandatoryUpdateSchema
);

module.exports = MandatoryUpdate;