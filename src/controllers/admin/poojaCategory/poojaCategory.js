const PoojaCategory = require("../../../models/poojaCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createPoojaCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    priority = 1,
    status = true,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Pooja Category name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const poojaData = {
    name: strToMap(name),
    description: strToMap(description),
    priority: Number(priority),
    status: Boolean(status),
  };

  const newPoojaCategory = await PoojaCategory.create(poojaData);

  // Flatten response
  const responseLang = lang || "en";
  const flat = newPoojaCategory.toObject();

  flat.name = getLocalizedValue(newPoojaCategory.name, responseLang) || "";
  flat.description = getLocalizedValue(newPoojaCategory.description, responseLang) || "";

  res.status(201).json({
    status: true,
    message: "Pooja Category created successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== UPDATE ======================
exports.updatePoojaCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    priority,
    status,
    lang = "en",
  } = req.body;

  const poojaId = req.params.id;

  const poojaCategory = await PoojaCategory.findById(poojaId);
  if (!poojaCategory) return next(new AppError("Pooja Category not found", 404));

  const poojaData = {};

  // Helper to update Map fields
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    poojaData[fieldName] = new Map(poojaCategory[fieldName] || []);
    poojaData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("description", description);

  if (priority !== undefined) poojaData.priority = Number(priority);
  if (status !== undefined) poojaData.status = Boolean(status);

  const updatedPoojaCategory = await PoojaCategory.findByIdAndUpdate(
    poojaId,
    poojaData,
    { new: true, runValidators: true }
  );

  const responseLang = lang || "en";
  const flat = updatedPoojaCategory.toObject();

  flat.name = getLocalizedValue(updatedPoojaCategory.name, responseLang) || "";
  flat.description = getLocalizedValue(updatedPoojaCategory.description, responseLang) || "";

  res.status(200).json({
    status: true,
    message: "Pooja Category updated successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== GET ALL ======================
exports.getAllPoojaCategories = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, lang = "en", status } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaCategory,
    null,
    query
  );

  const poojaCategories = await PoojaCategory.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = poojaCategories.map((cat) => {
    const obj = cat.toObject();
    obj.name = getLocalizedValue(cat.name, preferredLang) || "";
    obj.description = getLocalizedValue(cat.description, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja Categories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getPoojaCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const poojaCategory = await PoojaCategory.findById(req.params.id);

  if (!poojaCategory) return next(new AppError("Pooja Category not found", 404));

  const obj = poojaCategory.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(poojaCategory.name, preferredLang) || "";
  obj.description = getLocalizedValue(poojaCategory.description, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Pooja Category fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deletePoojaCategory = catchAsync(async (req, res, next) => {
  const poojaCategory = await PoojaCategory.findById(req.params.id);

  if (!poojaCategory) return next(new AppError("Pooja Category not found", 404));

  await PoojaCategory.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Pooja Category deleted successfully",
    data: null,
  });
});