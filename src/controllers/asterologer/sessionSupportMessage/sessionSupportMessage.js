const ConsultationSupport = require("../../../models/sessionSupport");
const SessionSupportMessage = require("../../../models/sessionSupportMessage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

const SupportSession = ConsultationSupport;

// ====================== GET ALL MESSAGES (Astrologer) ======================
// GET /astrologer/support-session/:supportSessionId/messages
exports.getSupportMessagesAstrologer = catchAsync(async (req, res, next) => {
  const { supportSessionId } = req.params;
  const { page = 1, limit = 50 } = req.query;
  const astrologerId = req.user._id;

  const session = await SupportSession.findById(supportSessionId);
  if (!session) {
    return next(new AppError("Support session not found", 404));
  }

  // Only assigned astrologer can read
  if (String(session.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized to view these messages", 403));
  }

  const skip = (Number(page) - 1) * Number(limit);

  const messages = await SessionSupportMessage.find({
    supportSession: supportSessionId,
    deletedForEveryone: false,
  })
    .sort({ timestamp: 1 })
    .skip(skip)
    .limit(Number(limit))
    .lean();

  const filtered = messages.filter((msg) => {
    const isSender = String(msg.sender) === String(astrologerId);
    if (isSender && msg.deletedForSender) return false;
    if (!isSender && msg.deletedForRecipient) return false;
    return true;
  });

  const total = await SessionSupportMessage.countDocuments({
    supportSession: supportSessionId,
    deletedForEveryone: false,
  });

  // Mark unread messages (from user) as read
  await SessionSupportMessage.updateMany(
    {
      supportSession: supportSessionId,
      recipient: astrologerId,
      recipientModel: "Astrologer",
      isRead: false,
    },
    { $set: { isRead: true } },
  );

  res.status(200).json({
    status: true,
    message: "Messages fetched successfully",
    total,
    page: Number(page),
    limit: Number(limit),
    data: filtered,
  });
});

// ====================== SEND MESSAGE (Astrologer) ======================
// POST /astrologer/support-session/:supportSessionId/messages
exports.sendSupportMessageAstrologer = catchAsync(async (req, res, next) => {
  const { supportSessionId } = req.params;
  const { message } = req.body;
  const astrologerId = req.user._id;

  const session = await SupportSession.findById(supportSessionId);
  if (!session) {
    return next(new AppError("Support session not found", 404));
  }

  if (String(session.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  const media = [];

  if (req.uploadedFiles?.media?.length) {
    for (const file of req.uploadedFiles.media) {
      const mime = file.mimetype || file.mimeType || "";
      let type = "other";

      if (mime.startsWith("image/")) type = "image";
      else if (mime.startsWith("video/")) type = "video";
      else if (mime === "application/pdf") type = "pdf";
      else if (
        mime.includes("document") ||
        mime.includes("msword") ||
        mime.includes("officedocument")
      )
        type = "document";
      else if (mime === "text/csv" || mime.includes("csv")) type = "csv";

      media.push({
        url: file.cdnUrl || file.path || file.location || "",
        type,
        mimeType: mime,
        fileName: file.originalname || file.fileName || "",
        fileSize: file.size || 0,
      });
    }
  }

  if ((!message || !String(message).trim()) && media.length === 0) {
    return next(new AppError("Message text or media is required", 400));
  }

  const newMessage = await SessionSupportMessage.create({
    sender: astrologerId,
    senderModel: "Astrologer",
    recipient: session.user,
    recipientModel: "User",
    message: message ? String(message).trim() : undefined,
    media,
    supportSession: supportSessionId,
  });

  res.status(201).json({
    status: true,
    message: "Message sent successfully",
    data: newMessage,
  });
});

// ====================== DELETE MESSAGE FOR ME (Astrologer) ======================
exports.deleteSupportMessageForMeAstrologer = catchAsync(
  async (req, res, next) => {
    const { messageId } = req.params;
    const astrologerId = req.user._id;

    const msg = await SessionSupportMessage.findById(messageId);
    if (!msg) return next(new AppError("Message not found", 404));

    const isSender = String(msg.sender) === String(astrologerId);
    const isRecipient = String(msg.recipient) === String(astrologerId);

    if (!isSender && !isRecipient) {
      return next(new AppError("Not authorized", 403));
    }

    if (isSender) msg.deletedForSender = true;
    if (isRecipient) msg.deletedForRecipient = true;

    await msg.save();

    res.status(200).json({
      status: true,
      message: "Message deleted for you",
      data: null,
    });
  },
);

// ====================== LIST MY SUPPORT SESSIONS (Astrologer) ======================
// Optional but useful
exports.getMySupportSessionsAstrologer = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { page = 1, limit = 20 } = req.query;

  const skip = (Number(page) - 1) * Number(limit);

  const filter = { astrologer: astrologerId };

  const [sessions, total] = await Promise.all([
    SupportSession.find(filter)
      .populate("user", "name mobile email profileImage")
      .populate("chatSession")
      .populate("consultationBooking")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    SupportSession.countDocuments(filter),
  ]);

  // Unread count per session
  const data = await Promise.all(
    sessions.map(async (s) => {
      const unreadCount = await SessionSupportMessage.countDocuments({
        supportSession: s._id,
        recipient: astrologerId,
        recipientModel: "Astrologer",
        isRead: false,
        deletedForEveryone: false,
      });
      return { ...s, unreadCount };
    }),
  );

  res.status(200).json({
    status: true,
    message: "Support sessions fetched successfully",
    total,
    page: Number(page),
    limit: Number(limit),
    data,
  });
});
