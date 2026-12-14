const Astrologer = require("../../../models/asteroLogerSchema");
const Notify = require("../../../models/notify");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const {
  statusNotification,
} = require("../../firebaseNotification/statusNotification");


// Helper function to get localized value with fallback
const getLocalizedValue = (mapField, lang, fallback = "en") => {
  if (!mapField || !(mapField instanceof Map)) return "";
  return mapField.get(lang) || mapField.get(fallback) || "";
};

// Get all notifications for an astrologer
exports.userNotifyList = async (req, res, next) => {
  try {
    const astrologerId = req.user._id;
    const { type, page = 1, limit = 10 } = req.query;

    // Verify astrologer
    const astrologer = await Astrologer.findById(astrologerId);
    if (!astrologer) {
      return next(new AppError("Astrologer not found", 404));
    }

    // Determine language
    const responseLang = astrologer.preferredLanguage || "en";

    // Build query
    const query = { astrologer: astrologerId , isNotify: false };
    if (type && ["chat", "video", "voice"].includes(type)) {
      query.type = type;
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Fetch notifications
    const notifications = await Notify.find(query)
      .populate("user", "name profileImage")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Notify.countDocuments(query);

    // Transform notifications
    const transformedNotifications = notifications.map((notify) => {
      const obj = notify.toObject();

      // Localize title and message
      obj.title = getLocalizedValue(notify.title, responseLang);
      obj.message = getLocalizedValue(notify.message, responseLang);

      // Localize user name
      if (obj.user && notify.user && notify.user.name) {
        obj.user.name = getLocalizedValue(notify.user.name, responseLang);
      }

      return obj;
    });

    res.status(200).json({
      status: true,
      message: "Waiting list retrieved successfully",
      data: {
        notifications: transformedNotifications,
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(
      new AppError(`Failed to retrieve notifications: ${error.message}`, 500)
    );
  }
};

// Notify a specific user when astrologer is free for a service
exports.notifyToUser = async (req, res, next) => {
  try {
    const { notifyId } = req.body;

    // Validate input
    if (!notifyId) {
      return next(new AppError("Notification ID is required", 400));
    }

    // Find notification
    const notification = await Notify.findById(notifyId)
      .populate("user")
      .populate("astrologer");

    if (!notification) {
      return next(new AppError("Notification not found", 404));
    }

    // Verify user exists
    const user = await User.findById(notification.user._id);
    if (!user) {
      return next(new AppError("User not found", 404));
    }

    // Determine user language
    const responseLang = user.preferredLanguage || "en";

    // Localize astrologer name
    const astrologerName =
      getLocalizedValue(notification.astrologer.name, responseLang) ||
      "Astrologer";

    // Generate localized title & message
    const title = `${astrologerName} is Available`;
    const message = `${astrologerName} is now free for ${notification.type} consultations.`;

    // Send Firebase notification
    if (user.fcmToken) {
      await statusNotification(user.fcmToken, title, message, {
        notificationId: notification._id.toString(),
        userId: notification.user._id.toString(),
        astrologerId: notification.astrologer._id.toString(),
        astrologerName: astrologerName,
        type: notification.type,
      });
    }

    notification.isNotify = true;
    await notification.save();

    res.status(201).json({
      status: true,
      message: "Notification sent successfully",
    });
  } catch (error) {
    next(
      new AppError(
        `Failed to send free service notification: ${error.message}`,
        500
      )
    );
  }
};