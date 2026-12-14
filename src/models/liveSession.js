const mongoose = require("mongoose");

const liveSessionSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    default: "",
  },
  status: {
    type: String,
    enum: ["scheduled", "live", "ended"],
    default: "scheduled",
  },
  scheduleSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ScheduleSession",
  },
  startTime: {
    type: Date,
    required: true,
  },
  endTime: {
    type: Date,
  },
  channelName: {
    type: String,
    required: true,
    unique: true,
  },
  viewCount: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

liveSessionSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

liveSessionSchema.virtual("startTimeIST").get(function () {
  return require("moment-timezone")(this.startTime)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

liveSessionSchema.virtual("endTimeIST").get(function () {
  return this.endTime
    ? require("moment-timezone")(this.endTime)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss")
    : null;
});

liveSessionSchema.set("toJSON", { virtuals: true });

const LiveSession = mongoose.model("LiveSession", liveSessionSchema);
module.exports = LiveSession;