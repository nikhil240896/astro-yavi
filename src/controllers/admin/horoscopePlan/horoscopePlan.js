const HoroscopePlan = require("../../../models/horoscopePlan");
const AppError = require("../../../utils/AppError");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");


// ─── CREATE PLAN ─────────────────────────────────────────────────────────────
exports.createPlan = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    duration,
    durationUnit,
    price,
    discountText,
    badge,
    features = [],
    status = true,
    lang = "en",
    notifyType
  } = req.body;

  if (!title || !price || !duration) {
    return next(new AppError("Title, price and duration are required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const featureMaps = features.map((f) => new Map([[lang, String(f).trim()]]));

  const planData = {
    title: strToMap(title),
    description: strToMap(description),
    features: featureMaps,
    duration: Number(duration),
    durationUnit,
    price: Number(price),
    discountText,
    badge,
    status: Boolean(status),
    notifyType
  };

  const newPlan = await HoroscopePlan.create(planData);

  const flat = newPlan.toObject();

  flat.title = getLocalizedValue(newPlan.title, lang) || "";
  flat.description = getLocalizedValue(newPlan.description, lang) || "";

  flat.features = newPlan.features.map(
    (f) => getLocalizedValue(f, lang) || ""
  );

  res.status(201).json({
    status: true,
    message: "Horoscope plan created successfully",
    data: flat,
    usedLanguage: lang,
  });
});


// ─── GET ALL PLANS ───────────────────────────────────────────────────────────
exports.getAllPlans = catchAsync(async (req, res) => {
  const {
    search,
    status,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    notifyType
  } = req.query;

  let query = {};

  if(status !== undefined) {
    query.status = status === "true";
  }

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };

    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      { "description.en": regex },
      { "description.hi": regex },
    ];
  }


  if(notifyType) query.notifyType = notifyType;
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    HoroscopePlan,
    null,
    query
  );

  const plans = await HoroscopePlan.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const flattened = plans.map((plan) => {
    const obj = plan.toObject();

    obj.title = getLocalizedValue(plan.title, lang) || "";
    obj.description = getLocalizedValue(plan.description, lang) || "";

    obj.features = plan.features.map(
      (f) => getLocalizedValue(f, lang) || ""
    );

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
  const { lang = "en" } = req.query;

  const plan = await HoroscopePlan.findById(req.params.id);

  if (!plan) {
    return next(new AppError("Plan not found", 404));
  }

  const obj = plan.toObject();

  obj.title = getLocalizedValue(plan.title, lang) || "";
  obj.description = getLocalizedValue(plan.description, lang) || "";

  obj.features = plan.features.map(
    (f) => getLocalizedValue(f, lang) || ""
  );

  res.status(200).json({
    status: true,
    message: "Plan fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});


// ─── UPDATE PLAN ─────────────────────────────────────────────────────────────
exports.updatePlan = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    duration,
    durationUnit,
    price,
    discountText,
    badge,
    features,
    status,
    lang = "en",
    notifyType
  } = req.body;

  const plan = await HoroscopePlan.findById(req.params.id);

  if (!plan) {
    return next(new AppError("Plan not found", 404));
  }

  const planData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;

    const trimmed = String(value).trim();
    if (!trimmed) return;

    if (!planData[fieldName]) {
      planData[fieldName] = new Map(plan[fieldName] || []);
    }

    planData[fieldName].set(lang, trimmed);
  };

  updateMapField("title", title);
  updateMapField("description", description);

  if (duration !== undefined) planData.duration = Number(duration);
  if (durationUnit !== undefined) planData.durationUnit = durationUnit;
  if (price !== undefined) planData.price = Number(price);
  if (discountText !== undefined) planData.discountText = discountText;
  if (badge !== undefined) planData.badge = badge;
  if (status !== undefined) planData.status = Boolean(status);

  if(notifyType !== undefined) planData.notifyType = notifyType;  

  if (features && Array.isArray(features)) {
    planData.features = features.map(
      (f) => new Map([[lang, String(f).trim()]])
    );
  }

  const updatedPlan = await HoroscopePlan.findByIdAndUpdate(
    req.params.id,
    planData,
    {
      new: true,
      runValidators: true,
    }
  );

  const flat = updatedPlan.toObject();

  flat.title = getLocalizedValue(updatedPlan.title, lang) || "";
  flat.description =
    getLocalizedValue(updatedPlan.description, lang) || "";

  flat.features = updatedPlan.features.map(
    (f) => getLocalizedValue(f, lang) || ""
  );

  res.status(200).json({
    status: true,
    message: "Plan updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});


// ─── DELETE PLAN ─────────────────────────────────────────────────────────────
exports.deletePlan = catchAsync(async (req, res, next) => {
  const plan = await HoroscopePlan.findById(req.params.id);

  if (!plan) {
    return next(new AppError("Plan not found", 404));
  }

  plan.status = false;
  await plan.save({ validateBeforeSave: false });

  // await HoroscopePlan.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Plan deleted successfully",
    data: null,
  });
});