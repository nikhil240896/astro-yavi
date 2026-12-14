const mongoose = require("mongoose");

const scheduleSessionSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  title: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  description: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  scheduleTimeAndDate: {
    type: Date,
    required: true,
  },
  endTime: { type: Date, required: true },
  isExpired: { type: Boolean, default: false },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

scheduleSessionSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

scheduleSessionSchema.virtual("scheduleTimeAndDateIST").get(function () {
  return require("moment-timezone")(this.startTime)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

scheduleSessionSchema.set("toJSON", { virtuals: true });

const ScheduleSession = mongoose.model(
  "ScheduleSession",
  scheduleSessionSchema,
);
module.exports = ScheduleSession;
