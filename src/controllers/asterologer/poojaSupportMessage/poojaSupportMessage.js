const PoojaSupportMessage = require("../../../models/poojaSupportMessage");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");


// ─── 1. Send Message (Astrologer -> User) ────────────────────────────────────
exports.sendAstrologerPoojaSupportMessage = catchAsync(async (req, res, next) => {
    const astrologerId = req.user._id;
    const { user, poojaTransaction, message } = req.body;

    if (!user) {
      return next(new AppError("User is required", 400));
    }
    if (!poojaTransaction) {
      return next(new AppError("Pooja Transaction is required", 400));
    }
    if (!message || !String(message).trim()) {
      return next(new AppError("Message is required", 400));
    }

    const userDoc = await User.findById(user);
    if (!userDoc) {
      return next(new AppError("User not found", 404));
    }

    const newMessage = await PoojaSupportMessage.create({
      user,
      astrologer: astrologerId,
      poojaTransaction,
      sentBy: "astrologer", // Hardcoded
      message: String(message).trim(),
    });

    res.status(201).json({
      status: true,
      message: "Support message sent successfully",
      data: newMessage,
    });
  },
);

// ─── 2. Get Messages with User (Astrologer Side) ─────────────────────────────
exports.getAstrologerPoojaSupportMessages = catchAsync(async (req, res, next) => {
    const astrologerId = req.user._id;
    const {
      user: userId,
      poojaTransaction: poojaTransactionId,
      page: currentPage = 1,
      limit: currentLimit = 20,
    } = req.query;

    if (!userId) {
      return next(new AppError("userId is required", 400));
    }

    const query = {
      astrologer: astrologerId,
      user: userId,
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
  },
);