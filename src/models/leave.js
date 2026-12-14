const mongoose = require("mongoose");

const leaveSchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date, //by default start date he end date hoga agar pass nhe kiya to
    },
    reason: {
      type: String,
    },
    startTime: String,
    endTime: String,
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

const Leave = mongoose.model("Leave", leaveSchema);
module.exports = Leave;
