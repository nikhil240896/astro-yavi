const HoroscopePlan = require("../../../models/horoscopePlan");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ─── GET ALL PLANS ───────────────────────────────────────────────────────────
exports.getAllPlans = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    notifyType,
  } = req.query;

  let query = {};

  const lang = req.user?.preferredLanguage || "en";

  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), "i");

    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      { "description.en": regex },
      { "description.hi": regex },
    ];
  }

  if (notifyType) query.notifyType = notifyType;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    HoroscopePlan,
    null,
    query,
  );

  const plans = await HoroscopePlan.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const flattened = plans.map((plan) => {
    const obj = plan.toObject();

    obj.title = getLocalizedValue(plan.title, lang) || "";
    obj.description = getLocalizedValue(plan.description, lang) || "";

    obj.features = plan.features.map((f) => getLocalizedValue(f, lang) || "");

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Plans fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ─── GET SINGLE PLAN ─────────────────────────────────────────────────────────
exports.getPlan = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const lang = req.user?.preferredLanguage || "en";

  const plan = await HoroscopePlan.findById(id);

  if (!plan) {
    return next(new AppError("Plan not found", 404));
  }

  const obj = plan.toObject();

  obj.title = getLocalizedValue(plan.title, lang) || "";
  obj.description = getLocalizedValue(plan.description, lang) || "";

  obj.features = plan.features.map((f) => getLocalizedValue(f, lang) || "");

  res.status(200).json({
    status: true,
    message: "Plan fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});



