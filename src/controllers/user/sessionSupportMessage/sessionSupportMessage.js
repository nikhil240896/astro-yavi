const ConsultationSupport = require("../../../models/sessionSupport");
const SessionSupportMessage = require("../../../models/sessionSupportMessage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles"); // optional

// Support session model — apne actual model name se match karo
const SupportSession = ConsultationSupport;

// ====================== GET ALL MESSAGES (User) ======================
// GET /support-session/:supportSessionId/messages
exports.getSupportMessages = catchAsync(async (req, res, next) => {
  const { supportSessionId } = req.params;
  const { page = 1, limit = 50 } = req.query;
  const userId = req.user._id;

  const session = await SupportSession.findById(supportSessionId);
  if (!session) {
    return next(new AppError("Support session not found", 404));
  }

  // Only participant can read
  if (String(session.user) !== String(userId)) {
    return next(new AppError("Not authorized to view these messages", 403));
  }

  const skip = (Number(page) - 1) * Number(limit);

  const filter = {
    supportSession: supportSessionId,
    deletedForEveryone: false,
    // Hide messages user deleted for self
    $or: [
      { deletedForSender: false },
      { sender: { $ne: userId } },
    ],
  };

  // Simpler filter: exclude permanently deleted + user soft-deleted
  const messages = await SessionSupportMessage.find({
    supportSession: supportSessionId,
    deletedForEveryone: false,
  })
    .sort({ timestamp: 1 }) // oldest first (chat style)
    .skip(skip)
    .limit(Number(limit))
    .lean();

  // Filter out messages deleted for this user
  const filtered = messages.filter((msg) => {
    const isSender = String(msg.sender) === String(userId);
    if (isSender && msg.deletedForSender) return false;
    if (!isSender && msg.deletedForRecipient) return false;
    return true;
  });

  const total = await SessionSupportMessage.countDocuments({
    supportSession: supportSessionId,
    deletedForEveryone: false,
  });

  // Mark unread messages (from astrologer) as read
  await SessionSupportMessage.updateMany(
    {
      supportSession: supportSessionId,
      recipient: userId,
      recipientModel: "User",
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

// ====================== SEND MESSAGE (User) ======================
// POST /support-session/:supportSessionId/messages
// multipart: message (text optional), media files optional
exports.sendSupportMessage = catchAsync(async (req, res, next) => {
  const { supportSessionId } = req.params;
  const { message } = req.body;
  const userId = req.user._id;

  const session = await SupportSession.findById(supportSessionId);
  if (!session) {
    return next(new AppError("Support session not found", 404));
  }

  if (String(session.user) !== String(userId)) {
    return next(new AppError("Not authorized", 403));
  }

  // Build media array from uploaded files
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

  // At least text or media required
  if ((!message || !String(message).trim()) && media.length === 0) {
    return next(new AppError("Message text or media is required", 400));
  }

  const newMessage = await SessionSupportMessage.create({
    sender: userId,
    senderModel: "User",
    recipient: session.astrologer,
    recipientModel: "Astrologer",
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

// ====================== DELETE MESSAGE FOR ME (User) ======================
exports.deleteSupportMessageForMe = catchAsync(async (req, res, next) => {
  const { messageId } = req.params;
  const userId = req.user._id;

  const msg = await SessionSupportMessage.findById(messageId);
  if (!msg) return next(new AppError("Message not found", 404));

  const isSender = String(msg.sender) === String(userId);
  const isRecipient = String(msg.recipient) === String(userId);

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
});