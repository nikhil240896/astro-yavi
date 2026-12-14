const Notification = require("../../../models/notification");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

// ─── 1. List notifications (Astrologer) ──────────────────────────────────────
exports.getAstrologerNotifications = catchAsync(async (req, res, next) => {
  const astrologerId = req.astrologer._id;
  const { page = 1, limit = 10 } = req.query;

  const skip = (Number(page) - 1) * Number(limit);

  const [notifications, totalDocs, unreadCount] = await Promise.all([
    Notification.find({
      recipient: astrologerId,
      recipientModel: "Astrologer",
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),

    Notification.countDocuments({
      recipient: astrologerId,
      recipientModel: "Astrologer",
    }),

    Notification.countDocuments({
      recipient: astrologerId,
      recipientModel: "Astrologer",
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
    })),
  });
});

// ─── 2. Detail + mark as read (Astrologer) ───────────────────────────────────
exports.getAstrologerNotificationDetail = catchAsync(async (req, res, next) => {
  const astrologerId = req.astrologer._id;
  const { id } = req.params;

  const notification = await Notification.findOne({
    _id: id,
    recipient: astrologerId,
    recipientModel: "Astrologer",
  });

  if (!notification) {
    return next(new AppError("Notification not found", 404));
  }

  // Mark notification as read
  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
  }

  res.status(200).json({
    status: true,
    message: "Notification detail fetched successfully",
    data: notification,
  });
});