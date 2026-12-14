const NotificationSetting = require("../../../models/notificationSetting");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");


exports.updateNotificationSettings = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const {
    chatNotification,
    liveEventNotification,
    emailNotification,
    smsNotification,
  } = req.body;

  // PUT API -> all fields are required
  if (
    typeof chatNotification !== "boolean" ||
    typeof liveEventNotification !== "boolean" ||
    typeof emailNotification !== "boolean" ||
    typeof smsNotification !== "boolean"
  ) {
    return next(
      new AppError(
        "chatNotification, liveEventNotification, emailNotification and smsNotification must be boolean values.",
        400
      )
    );
  }

  const notificationSetting = await NotificationSetting.findOneAndUpdate(
    { user: userId },
    {
      $set: {
        chatNotification,
        liveEventNotification,
        emailNotification,
        smsNotification,
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  return res.status(200).json({
    status: true,
    message: "Notification settings updated successfully.",
    data: notificationSetting,
  });
});


exports.getNotificationSettings = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  let notificationSetting = await NotificationSetting.findOne({ user: userId });

  // Agar document exist nahi karta to default values ke saath create kar do
  if (!notificationSetting) {
    notificationSetting = await NotificationSetting.create({
      user: userId,
    });
  }

  return res.status(200).json({
    status: true,
    message: "Notification settings fetched successfully.",
    data: notificationSetting,
  });
});