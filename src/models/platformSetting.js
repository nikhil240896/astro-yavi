const mongoose = require("mongoose");
const platformSettingSchema = new mongoose.Schema({
  freeChatMinute: {
    type: Number,
    default: 2, //only for the new user (user those have not any chat session)
  },
  isFreeService: {
    type: Boolean,
    default: false,
  },
  isCommission: {
    type: Boolean,
    default: true,
  },
  appVersion: {
    type: String,
    default: "1.0.0",
  },
  consultSupportDays: {
    type: Number,
    default: 7,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Platform = mongoose.model("Platform", platformSettingSchema);
module.exports = Platform;
