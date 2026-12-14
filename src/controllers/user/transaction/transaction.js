const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");

exports.getTransactionHistory = catchAsync(async (req, res, next) => {
  const {
    status,
    type,
    startDate,
    endDate,
    search,
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  let query = {};
  const userId = req.user._id;

  if (userId) {
    query.user = userId;
  }

  if (status) {
    if (!["pending", "success", "failed"].includes(status)) {
      return next(new AppError("Invalid status value", 400));
    }
    query.status = status;
  }

  if (type) {
    if (type !== "walletRecharge") {
      return next(new AppError("Invalid type value", 400));
    }
    query.type = type;
  }

  // Date Filter
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (search) {
    query.description = { $regex: search, $options: "i" };
  }

  // ====================== PAGINATION ======================
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Transaction,
    null,
    query,
  );

  // Fetch transactions with pagination
  const transactions = await Transaction.find(query)
    .populate("user", "name email mobile")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    message: "Transaction history fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: transactions,
  });
});
