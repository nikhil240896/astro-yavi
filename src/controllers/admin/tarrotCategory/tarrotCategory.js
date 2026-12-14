const TarrotCategory = require("../../../models/tarrotCategory"); // adjust path
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createTarrotCategory = catchAsync(async (req, res, next) => {
  const { name, priority, status = true, lang = "en" } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Category name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const categoryData = {
    name: strToMap(name),
    priority: Number(priority) || 1,
    status: Boolean(status),
  };

  const newCategory = await TarrotCategory.create(categoryData);

  // Flatten response
  const responseLang = lang || "en";
  const flat = newCategory.toObject();
  flat.name = getLocalizedValue(newCategory.name, responseLang) || "";

  res.status(201).json({
    status: true,
    message: "Tarrot category created successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== UPDATE ======================
exports.updateTarrotCategory = catchAsync(async (req, res, next) => {
  const { name, priority, status, lang = "en" } = req.body;
  const categoryId = req.params.id;

  const category = await TarrotCategory.findById(categoryId);
  if (!category) return next(new AppError("Tarrot category not found", 404));

  const categoryData = {};

  // Helper to update Map fields
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    categoryData[fieldName] = new Map(category[fieldName] || []);
    categoryData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);

  if (priority !== undefined) categoryData.priority = Number(priority);
  if (status !== undefined) categoryData.status = Boolean(status);

  const updatedCategory = await TarrotCategory.findByIdAndUpdate(
    categoryId,
    categoryData,
    { new: true, runValidators: true },
  );

  // Flatten response
  const responseLang = lang || "en";
  const flat = updatedCategory.toObject();
  flat.name = getLocalizedValue(updatedCategory.name, responseLang) || "";

  res.status(200).json({
    status: true,
    message: "Tarrot category updated successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== GET ALL ======================
exports.getAllTarrotCategories = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
  } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
      // Add more language keys if needed
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    TarrotCategory,
    null,
    query,
  );

  const categories = await TarrotCategory.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = categories.map((cat) => {
    const obj = cat.toObject();
    obj.name = getLocalizedValue(cat.name, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Tarrot categories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getTarrotCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;
  const category = await TarrotCategory.findById(req.params.id);

  if (!category) return next(new AppError("Tarrot category not found", 404));

  const obj = category.toObject();
  const preferredLang = lang || "en";
  obj.name = getLocalizedValue(category.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Tarrot category fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteTarrotCategory = catchAsync(async (req, res, next) => {
  const category = await TarrotCategory.findById(req.params.id);

  if (!category) return next(new AppError("Tarrot category not found", 404));

  await TarrotCategory.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Tarrot category deleted successfully",
    data: null,
  });
});
