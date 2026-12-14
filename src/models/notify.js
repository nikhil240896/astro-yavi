const mongoose = require("mongoose");
const moment = require("moment-timezone");

const notifySchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User", 
    required: true 
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },

  title: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  message: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  type: {
    type: String,
    enum: ["chat", "video", "voice"],
    default: "chat",
  },

  isNotify: { type: Boolean, default: false },

  createdAt: { 
    type: Date, 
    default: Date.now 
  },
});

// Virtual field for IST time
notifySchema.virtual("createdAtIST").get(function () {
  return moment(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

notifySchema.set("toJSON", { virtuals: true });

const Notify = mongoose.model("Notify", notifySchema);
module.exports = Notify;