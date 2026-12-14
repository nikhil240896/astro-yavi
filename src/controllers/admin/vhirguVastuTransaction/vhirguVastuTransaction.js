const moment = require("moment-timezone");
const VhirguVastuTransaction = require("../../../models/vhirguvastutransaction");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");


exports.getAllVhirguVastuTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    paymentStatus,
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
    VhirguVastuTransaction,
    null,
    query
  );

  // ✅ Fetch Transactions
  const transactions = await VhirguVastuTransaction.find(query)
    .populate("user", "name email mobile")
    .populate(
      "vhirguVastu",
      "name subTittle benefits description thumbImage"
    )
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ Localization
  const localizedData = transactions.map((txn) => {
    const obj = txn.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // VHIRGU VASTU
    if (obj.vhirguVastu?.name) {
      obj.vhirguVastu.name = getLocalizedValue(
        obj.vhirguVastu.name,
        lang
      );
    }

    if (obj.vhirguVastu?.subTittle) {
      obj.vhirguVastu.subTittle = getLocalizedValue(
        obj.vhirguVastu.subTittle,
        lang
      );
    }

    if (obj.vhirguVastu?.description) {
      obj.vhirguVastu.description = getLocalizedValue(
        obj.vhirguVastu.description,
        lang
      );
    }

    if (obj.vhirguVastu?.benefits) {
      obj.vhirguVastu.benefits =
        obj.vhirguVastu.benefits.get(lang) ||
        obj.vhirguVastu.benefits.get("en") ||
        [];
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Vhirgu vastu transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});



exports.getSingleVhirguVastuTransaction = catchAsync(
  async (req, res, next) => {
    const { id } = req.params;
    const { lang = "en" } = req.query;

    if (!id) {
      return next(new AppError("Transaction ID is required", 400));
    }

    const transaction = await VhirguVastuTransaction.findById(id)
      .populate("user", "name email mobile")
      .populate(
        "vhirguVastu",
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

    // VHIRGU VASTU
    if (obj.vhirguVastu?.name) {
      obj.vhirguVastu.name = getLocalizedValue(
        obj.vhirguVastu.name,
        lang
      );
    }

    if (obj.vhirguVastu?.subTittle) {
      obj.vhirguVastu.subTittle = getLocalizedValue(
        obj.vhirguVastu.subTittle,
        lang
      );
    }

    if (obj.vhirguVastu?.description) {
      obj.vhirguVastu.description = getLocalizedValue(
        obj.vhirguVastu.description,
        lang
      );
    }

    if (obj.vhirguVastu?.benefits) {
      obj.vhirguVastu.benefits =
        obj.vhirguVastu.benefits.get(lang) ||
        obj.vhirguVastu.benefits.get("en") ||
        [];
    }

    res.status(200).json({
      status: true,
      message: "Vhirgu vastu transaction fetched successfully",
      data: obj,
    });
  }
);