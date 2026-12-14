const moment = require("moment-timezone");
const ReikiHealingTransaction = require("../../../models/reikiHealingTransaction");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");


exports.getAllReikiHealingTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    paymentStatus,
    deliverStatus,
    startDate,
    endDate,
    search,
    lang = "en",
  } = req.query;

  let query = {};

  // ✅ Payment Status
  if (paymentStatus) {
    if (!["pending", "success", "failed"].includes(paymentStatus)) {
      return next(new AppError("Invalid paymentStatus", 400));
    }
    query.paymentStatus = paymentStatus;
  }

  // ✅ Delivery Status
  if (deliverStatus) {
    if (
      !["pending", "dispatched", "delivered", "cancelled"].includes(
        deliverStatus
      )
    ) {
      return next(new AppError("Invalid deliverStatus", 400));
    }
    query.deliverStatus = deliverStatus;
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

    query.createdAt = {
      $gte: start,
      $lte: end,
    };
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    return next(
      new AppError("Both startDate and endDate are required together", 400)
    );
  }

  // ✅ Search (Order ID / Transaction ID / User Name)
  if (search?.trim()) {
    const users = await User.find(
      {
        [`name.${lang}`]: {
          $regex: search.trim(),
          $options: "i",
        },
      },
      "_id"
    );

    const userIds = users.map((u) => u._id);

    query.$or = [
      {
        orderId: {
          $regex: search.trim(),
          $options: "i",
        },
      },
      {
        transactionId: {
          $regex: search.trim(),
          $options: "i",
        },
      },
    ];

    if (userIds.length) {
      query.$or.push({
        user: { $in: userIds },
      });
    }
  }

  // ✅ Pagination
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ReikiHealingTransaction,
    null,
    query
  );

  // ✅ Fetch Transactions
  const transactions = await ReikiHealingTransaction.find(query)
    .populate("user", "name email mobile")
    .populate(
      "reikiHealing",
      "name subTittle benefits description thumbImage"
    )
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ Localization
  const localizedData = transactions.map((txn) => {
    const obj = txn.toObject();

    // User
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // Reiki Healing
    if (obj.reikiHealing?.name) {
      obj.reikiHealing.name = getLocalizedValue(
        obj.reikiHealing.name,
        lang
      );
    }

    if (obj.reikiHealing?.subTittle) {
      obj.reikiHealing.subTittle = getLocalizedValue(
        obj.reikiHealing.subTittle,
        lang
      );
    }

    if (obj.reikiHealing?.description) {
      obj.reikiHealing.description = getLocalizedValue(
        obj.reikiHealing.description,
        lang
      );
    }

    if (obj.reikiHealing?.benefits) {
      obj.reikiHealing.benefits =
        obj.reikiHealing.benefits.get(lang) ||
        obj.reikiHealing.benefits.get("en") ||
        [];
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Reiki healing transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});



exports.getSingleReikiHealingTransaction = catchAsync(async (req, res, next) => {

  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("Transaction ID is required", 400));
  }

  const transaction = await ReikiHealingTransaction.findById(id)
    .populate("user", "name email mobile")
    .populate(
      "reikiHealing",
      "name subTittle benefits description thumbImage"
    );

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const obj = transaction.toObject();

  // USER
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  // REIKI HEALING
  if (obj.reikiHealing?.name) {
    obj.reikiHealing.name = getLocalizedValue(
      obj.reikiHealing.name,
      lang
    );
  }

  if (obj.reikiHealing?.subTittle) {
    obj.reikiHealing.subTittle = getLocalizedValue(
      obj.reikiHealing.subTittle,
      lang
    );
  }

  if (obj.reikiHealing?.description) {
    obj.reikiHealing.description = getLocalizedValue(
      obj.reikiHealing.description,
      lang
    );
  }

  if (obj.reikiHealing?.benefits) {
    obj.reikiHealing.benefits =
      obj.reikiHealing.benefits.get(lang) ||
      obj.reikiHealing.benefits.get("en") ||
      [];
  }

  res.status(200).json({
    status: true,
    message: "Reiki healing transaction fetched successfully",
    data: obj,
  });
}
);