const Notify = require("../../../models/notify");
const Astrologer = require("../../../models/asteroLogerSchema");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ====================== NOTIFY ASTROLOGER ======================
exports.notifyAstrologer = catchAsync(async (req, res, next) => {
  const { astrologerId, title, message, type } = req.body;
  const lang = req.body.lang || req.user?.preferredLanguage || "en";

  const userId = req.user._id;

  // Validation
  if (!astrologerId || !title?.trim() || !message?.trim()) {
    return next(
      new AppError("Astrologer ID, Title and Message are required", 400),
    );
  }

  if (!["chat", "video", "voice"].includes(type)) {
    return next(
      new AppError(
        "Invalid notification type. Must be chat, video or voice",
        400,
      ),
    );
  }

  // Check if user and astrologer exist
  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const astrologer = await Astrologer.findById(astrologerId);
  if (!astrologer) return next(new AppError("Astrologer not found", 404));

  // Create translatable Maps
  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const notificationData = {
    user: userId,
    astrologer: astrologerId,
    title: strToMap(title),
    message: strToMap(message),
    type: type || "chat",
  };

  const notification = await Notify.create(notificationData);

  // Populate for better response
  const populatedNotification = await Notify.findById(notification._id)
    .populate("user", "name displayName mobile")
    .populate("astrologer", "name displayName");

  // Flatten translatable fields for response
  const responseLang = lang || "en";
  const flat = populatedNotification.toObject();

  flat.title =
    getLocalizedValue(populatedNotification.title, responseLang) || "";
  flat.message =
    getLocalizedValue(populatedNotification.message, responseLang) || "";

  // Optional: Localize user & astrologer name
  if (flat.user) {
    flat.user.name = getLocalizedValue(flat.user.name, responseLang) || "";
    flat.user.displayName =
      getLocalizedValue(flat.user.displayName, responseLang) || "";
  }
  if (flat.astrologer) {
    flat.astrologer.name =
      getLocalizedValue(flat.astrologer.name, responseLang) || "";
    flat.astrologer.displayName =
      getLocalizedValue(flat.astrologer.displayName, responseLang) || "";
  }

  res.status(201).json({
    status: true,
    message: "Notification sent successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});
