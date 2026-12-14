const mongoose = require("mongoose");

const liveSessionMessageSchema = new mongoose.Schema({
  liveSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "LiveSession",
    required: true,
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "senderModel",
  },
  senderModel: {
    type: String,
    required: true,
    enum: ["User", "Astrologer"],
  },
  message: {
    type: String,
    required: true,
    trim: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

liveSessionMessageSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.timestamp)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

liveSessionMessageSchema.set("toJSON", { virtuals: true });

const LiveSessionMessage = mongoose.model(
  "LiveSessionMessage",
  liveSessionMessageSchema
);
module.exports = LiveSessionMessage;
