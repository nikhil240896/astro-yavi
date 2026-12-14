const moment = require("moment-timezone");
const HoroscopeTransaction = require("../../../models/horoscopeTransaction");
const HoroscopePlan = require("../../../models/horoscopePlan");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");

exports.getAllHoroscopeTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    status,
    notifyType,
    startDate,
    endDate,
    horoscopePlan,
    user,
    search,
    isActive, // "true" | "false"
    lang = "en",
  } = req.query;

  let query = {};
  const now = new Date();

  // ✅ Filters
  if (status) {
    if (!["pending", "success", "failed"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    query.status = status;
  }

  // ✅ notifyType filter — lives on HoroscopePlan, not on the transaction,
  // so resolve matching plan IDs first and filter transactions by them.
  if (notifyType) {
    if (!["whatsapp", "inApp"].includes(notifyType)) {
      return next(new AppError("Invalid notifyType", 400));
    }

    const matchingPlans = await HoroscopePlan.find(
      { notifyType },
      { _id: 1 }
    );
    const matchingPlanIds = matchingPlans.map((p) => p._id);

    query.horoscopePlan = { $in: matchingPlanIds };
  }

  // ✅ isActive filter — "active" = status success AND expiryDate in future
  // (same rule used in getActiveUsersHoroscopes). Since it's not a stored
  // field, translate it into status + expiryDate conditions on the query.
  if (isActive !== undefined) {
    if (!["true", "false"].includes(isActive)) {
      return next(new AppError("Invalid isActive value", 400));
    }

    if (isActive === "true") {
      // If a status filter was also passed and isn't "success", the two
      // filters contradict each other — active always implies success.
      if (status && status !== "success") {
        return next(
          new AppError("isActive=true requires status=success", 400)
        );
      }
      query.status = "success";
      query.expiryDate = { $gt: now };
    } else {
      // Not active = either not success, or expired/missing expiryDate
      query.$and = (query.$and || []).concat([
        {
          $or: [
            { status: { $ne: "success" } },
            { expiryDate: { $lte: now } },
            { expiryDate: { $exists: false } },
          ],
        },
      ]);
    }
  }

  // ✅ Date filter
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

  if (horoscopePlan) {
    query.horoscopePlan = horoscopePlan;
  }

  if (user) {
    query.user = user;
  }

  // ✅ Search
  if (search?.trim()) {
    query.$or = [
      { orderId: { $regex: search.trim(), $options: "i" } },
      { transactionId: { $regex: search.trim(), $options: "i" } },
    ];
  }

  // ✅ Pagination
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    HoroscopeTransaction,
    null,
    query
  );

  // ✅ Fetch
  const transactions = await HoroscopeTransaction.find(query)
    .populate("user", "name email mobile")
    .populate("horoscopePlan")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ 🔥 Localization Transform
  const localizedData = transactions.map((txn) => {
    const obj = txn.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // HOROSCOPE PLAN
    if (obj.horoscopePlan) {
      obj.horoscopePlan.title = getLocalizedValue(
        obj.horoscopePlan.title,
        lang
      );
      obj.horoscopePlan.description = getLocalizedValue(
        obj.horoscopePlan.description,
        lang
      );
      obj.horoscopePlan.features = (obj.horoscopePlan.features || []).map(
        (f) => getLocalizedValue(f, lang)
      );
    }

    // ✅ isActive key — same logic as getActiveUsersHoroscopes
    obj.isActive =
      obj.status === "success" &&
      !!obj.expiryDate &&
      new Date(obj.expiryDate) > now;

    return obj;
  });

  // ✅ Response
  res.status(200).json({
    status: true,
    message: "Horoscope transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});


exports.getSingleHoroscopeTransaction = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("Transaction ID is required", 400));
  }

  const transaction = await HoroscopeTransaction.findById(id)
    .populate("user", "name email mobile")
    .populate("horoscopePlan");

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  // ✅ Convert to plain object
  const obj = transaction.toObject();

  // ✅ 🔥 Localization

  // USER
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  // HOROSCOPE PLAN
  if (obj.horoscopePlan) {
    obj.horoscopePlan.title = getLocalizedValue(
      obj.horoscopePlan.title,
      lang
    );
    obj.horoscopePlan.description = getLocalizedValue(
      obj.horoscopePlan.description,
      lang
    );
    obj.horoscopePlan.features = (obj.horoscopePlan.features || []).map((f) =>
      getLocalizedValue(f, lang)
    );
  }

  res.status(200).json({
    status: true,
    message: "Horoscope transaction fetched successfully",
    data: obj,
  });
});