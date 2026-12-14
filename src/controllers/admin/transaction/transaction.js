const moment = require("moment-timezone");
const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");


exports.getAllTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    user,
    astrologer,
    chatSession,
    status,
    type,
    startDate,
    endDate,
    lang = "en",
  } = req.query;

  let query = {};

  // ✅ Filters
  if (user) query.user = user;
  if (astrologer) query.astrologer = astrologer;
  if (chatSession) query.chatSession = chatSession;

  // ✅ Status
  if (status) {
    if (!["pending", "success", "failed"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    query.status = status;
  }

  // ✅ Type
  if (type) {
    if (
      !["walletRecharge", "chat", "video", "voice", "debt", "giftCard"].includes(
        type
      )
    ) {
      return next(new AppError("Invalid type", 400));
    }
    query.type = type;
  }

  // ✅ Date Filter
  if (startDate && endDate) {
    const start = moment
      .tz(startDate, "YYYY-MM-DD", "Asia/Kolkata")
      .startOf("day")
      .utc()
      .toDate();

    const end = moment
      .tz(endDate, "YYYY-MM-DD", "Asia/Kolkata")
      .endOf("day")
      .utc()
      .toDate();

    query.createdAt = { $gte: start, $lte: end };
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    return next(
      new AppError("Both startDate and endDate are required together", 400)
    );
  }

  // ✅ Pagination
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Transaction,
    null,
    query
  );

  // ✅ Fetch
  const transactions = await Transaction.find(query)
    .populate("user", "name email mobile")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatSession")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ 🔥 Localization
  const localizedData = transactions.map((txn) => {
    const obj = txn.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // ASTROLOGER
    if (obj.astrologer?.name) {
      obj.astrologer.name = getLocalizedValue(
        obj.astrologer.name,
        lang
      );
    }

    if (obj.astrologer?.displayName) {
      obj.astrologer.displayName = getLocalizedValue(
        obj.astrologer.displayName,
        lang
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});


exports.getSingleTransaction = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("Transaction ID is required", 400));
  }

  const transaction = await Transaction.findById(id)
    .populate("user", "name email mobile")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatSession");

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const obj = transaction.toObject();

  // USER
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  // ASTROLOGER
  if (obj.astrologer?.name) {
    obj.astrologer.name = getLocalizedValue(
      obj.astrologer.name,
      lang
    );
  }

  if (obj.astrologer?.displayName) {
    obj.astrologer.displayName = getLocalizedValue(
      obj.astrologer.displayName,
      lang
    );
  }

  res.status(200).json({
    status: true,
    message: "Transaction fetched successfully",
    data: obj,
  });
});