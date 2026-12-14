const mongoose = require("mongoose");

const notificationSettingsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    chatNotification: {
      type: Boolean,
      default: true,
    },

    liveEventNotification: {
      type: Boolean,
      default: true,
    },

    emailNotification: {
      type: Boolean,
      default: false,
    },

    smsNotification: {
      type: Boolean,
      default: false,
    },

    createdAt: {
      type: Date,
      default: Date.now
    }
  },
);

const NotificationSetting = mongoose.model("NotificationSetting", notificationSettingsSchema);
module.exports = NotificationSetting;