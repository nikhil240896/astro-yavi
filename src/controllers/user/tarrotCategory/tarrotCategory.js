const TarrotCategory = require("../../../models/tarrotCategory"); // adjust path
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL ======================
exports.getAllTarrotCategories = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,

    status = true,
  } = req.query;

  let query = {};
  const lang = req.user.preferredLang || "en";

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
  const lang = req.user.preferredLang || "en";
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
