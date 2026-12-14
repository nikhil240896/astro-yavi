const mongoose = require("mongoose");

const slotSchema = new mongoose.Schema(
  {
    startTime: {
      type: String, // "10:00"
      required: true,
    },
    endTime: {
      type: String, // "13:00"
      required: true,
    },
  },
  { _id: true },
);

const shubhMuhuratSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
    },
    name: {
      type: Map,
      of: String,
      default: () => new Map(),
    },
    slots: {
      type: [slotSchema],
      default: [],
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    pooja: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pooja",
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
    },
  },
  {
    versionKey: false,
  },
);

shubhMuhuratSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const ShubhMuhurat = mongoose.model("ShubhMuhurat", shubhMuhuratSchema);
module.exports = ShubhMuhurat;
