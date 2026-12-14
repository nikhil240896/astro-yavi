const Notification = require("../../../models/notification");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");


const moment = require("moment-timezone");

const toIST = (date) =>
  date
    ? moment(date).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm:ss")
    : null;

// ─── 1. List notifications (User) ────────────────────────────────────────────
exports.getUserNotifications = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const { page = 1, limit = 10 } = req.query;

  const skip = (Number(page) - 1) * Number(limit);

  const [notifications, totalDocs, unreadCount] = await Promise.all([
    Notification.find({ recipient: userId, recipientModel: "User" })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),

    Notification.countDocuments({ recipient: userId, recipientModel: "User" }),

    Notification.countDocuments({
      recipient: userId,
      recipientModel: "User",
      isRead: false,
    }),
  ]);

  const totalPages = Math.ceil(totalDocs / Number(limit));

  res.status(200).json({
    status: true,
    message: "Notifications fetched successfully",
    unreadCount,
    pagination: {
      totalDocs,
      totalPages,
      currentPage: Number(page),
      limit: Number(limit),
      hasNextPage: Number(page) < totalPages,
      hasPrevPage: Number(page) > 1,
    },
    data: notifications.map((n) => ({
      _id: n._id,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: n.isRead,
      metadata: n.metadata,
      referenceId: n.referenceId,
      referenceModel: n.referenceModel,
      createdAt: n.createdAt,
      createdAtIST: toIST(n.createdAt),
    })),
  });
});

// ─── 2. Detail + mark as read (User) ─────────────────────────────────────────
exports.getUserNotificationDetail = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const { id } = req.params;

  const notification = await Notification.findOne({
    _id: id,
    recipient: userId,
    recipientModel: "User",
  });

  if (!notification) {
    return next(new AppError("Notification not found", 404));
  }

  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
  }

  const data = notification.toObject();
  data.createdAtIST = toIST(notification.createdAt);

  res.status(200).json({
    status: true,
    message: "Notification detail fetched successfully",
    data,
  });
});


exports.markAllUserNotificationsAsRead = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const result = await Notification.updateMany(
    {
      recipient: userId,
      recipientModel: "User",
      isRead: false, // Sirf unread notifications update hongi
    },
    {
      $set: {
        isRead: true,
      },
    }
  );

  res.status(200).json({
    status: true,
    message: "All notifications marked as read successfully",
    updatedCount: result.modifiedCount,
  });
});


exports.deleteUserNotification = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  
  const userId = req.user._id;

  const notification = await Notification.findOneAndDelete({
    _id: id,
    recipient: userId,
    recipientModel: "User",
  });

  if (!notification) {
    return next(new AppError("Notification not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Notification deleted successfully",
  });
});

