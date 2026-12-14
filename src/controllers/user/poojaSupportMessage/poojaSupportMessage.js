const PoojaSupportMessage = require("../../../models/poojaSupportMessage");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");


// ─── 1. Send Message (User -> Astrologer) ────────────────────────────────────
exports.sendUserPoojaSupportMessage = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const { astrologer, poojaTransaction, message } = req.body;

  if (!astrologer) {
    return next(new AppError("Astrologer is required", 400));
  }
  if (!poojaTransaction) {
    return next(new AppError("Pooja Transaction is required", 400));
  }
  if (!message || !String(message).trim()) {
    return next(new AppError("Message is required", 400));
  }

  const astrologerDoc = await Astrologer.findById(astrologer);
  if (!astrologerDoc) {
    return next(new AppError("Astrologer not found", 404));
  }

  const newMessage = await PoojaSupportMessage.create({
    user: userId,
    astrologer,
    poojaTransaction,
    sentBy: "user", // Hardcoded
    message: String(message).trim(),
  });

  res.status(201).json({
    status: true,
    message: "Support message sent successfully",
    data: newMessage,
  });
});

// ─── 2. Get Messages with Astrologer (User Side) ─────────────────────────────
exports.getUserPoojaSupportMessages = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const {
    astrologer: astrologerId,
    poojaTransaction: poojaTransactionId,
    page: currentPage = 1,
    limit: currentLimit = 20,
  } = req.query;

  if (!astrologerId) {
    return next(new AppError("astrologerId is required", 400));
  }

  const query = {
    user: userId,
    astrologer: astrologerId,
    poojaTransaction: poojaTransactionId,
  };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaSupportMessage,
    null,
    query,
  );

  const messages = await PoojaSupportMessage.find(query)
    .populate("user", "name profileImage")
    .populate("astrologer", "name displayName profileImage")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Support messages fetched successfully",
    data: messages,
  });
});