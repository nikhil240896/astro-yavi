const moment = require("moment-timezone");
const ReportPackageTransaction = require("../../../models/reportPackageTranasaction");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");

exports.getAllReportPackageTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    status,
    startDate,
    endDate,
    search,
    lang = "en",
  } = req.query;

  let query = {};

  // ✅ Status Filter
  if (status) {
    if (!["pending", "success", "failed"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    query.status = status;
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

  // ✅ Search (Order ID / Transaction ID / User Name / Member Name)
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
      {
        "memberData.name": {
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
    ReportPackageTransaction,
    null,
    query
  );

  // ✅ Fetch Transactions
  const transactions = await ReportPackageTransaction.find(query)
    .populate("user", "name email mobile")
    .populate("reportPackage", "title shortTite description thumbImage")
    .populate("reportPackageVariant", "variantName duration pages url")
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

    // REPORT PACKAGE
    if (obj.reportPackage?.title) {
      obj.reportPackage.title = getLocalizedValue(obj.reportPackage.title, lang);
    }

    if (obj.reportPackage?.shortTite) {
      obj.reportPackage.shortTite = getLocalizedValue(
        obj.reportPackage.shortTite,
        lang
      );
    }

    if (obj.reportPackage?.description) {
      obj.reportPackage.description = getLocalizedValue(
        obj.reportPackage.description,
        lang
      );
    }

    // REPORT PACKAGE VARIANT
    if (obj.reportPackageVariant?.variantName) {
      obj.reportPackageVariant.variantName = getLocalizedValue(
        obj.reportPackageVariant.variantName,
        lang
      );
    }

    if (obj.reportPackageVariant?.duration) {
      obj.reportPackageVariant.duration = getLocalizedValue(
        obj.reportPackageVariant.duration,
        lang
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Report package transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});


exports.getSingleReportPackageTransaction = catchAsync(
  async (req, res, next) => {
    const { id } = req.params;
    const { lang = "en" } = req.query;

    if (!id) {
      return next(new AppError("Transaction ID is required", 400));
    }

    const transaction = await ReportPackageTransaction.findById(id)
      .populate("user", "name email mobile")
      .populate("reportPackage", "title shortTite description thumbImage")
      .populate("reportPackageVariant", "variantName duration pages url");

    if (!transaction) {
      return next(new AppError("Transaction not found", 404));
    }

    const obj = transaction.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // REPORT PACKAGE
    if (obj.reportPackage?.title) {
      obj.reportPackage.title = getLocalizedValue(obj.reportPackage.title, lang);
    }

    if (obj.reportPackage?.shortTite) {
      obj.reportPackage.shortTite = getLocalizedValue(
        obj.reportPackage.shortTite,
        lang
      );
    }

    if (obj.reportPackage?.description) {
      obj.reportPackage.description = getLocalizedValue(
        obj.reportPackage.description,
        lang
      );
    }

    // REPORT PACKAGE VARIANT
    if (obj.reportPackageVariant?.variantName) {
      obj.reportPackageVariant.variantName = getLocalizedValue(
        obj.reportPackageVariant.variantName,
        lang
      );
    }

    if (obj.reportPackageVariant?.duration) {
      obj.reportPackageVariant.duration = getLocalizedValue(
        obj.reportPackageVariant.duration,
        lang
      );
    }

    res.status(200).json({
      status: true,
      message: "Report package transaction fetched successfully",
      data: obj,
    });
  }
);