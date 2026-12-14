const mongoose = require("mongoose");

const liveSessionViewerSchema = new mongoose.Schema({
  liveSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "LiveSession",
    required: true,
    index: true, // Index for faster queries by liveSession
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true, // Index for faster user lookups
  },
  joinedAt: {
    type: Date,
    default: Date.now,
  },
  leftAt: {
    type: Date,
  },
  blocked: {
    type: Boolean,
    default: false,
    index: true, // Index for filtering blocked users
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

liveSessionViewerSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

liveSessionViewerSchema.virtual("joinedAtIST").get(function () {
  return require("moment-timezone")(this.joinedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

liveSessionViewerSchema.virtual("leftAtIST").get(function () {
  return this.leftAt
    ? require("moment-timezone")(this.leftAt)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss")
    : null;
});

liveSessionViewerSchema.set("toJSON", { virtuals: true });

const LiveSessionViewer = mongoose.model("LiveSessionViewer", liveSessionViewerSchema);
module.exports = LiveSessionViewer;
