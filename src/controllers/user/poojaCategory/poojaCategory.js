const PoojaCategory = require("../../../models/poojaCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");



// ====================== GET ALL ======================
exports.getAllPoojaCategories = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, } = req.query;

  let query = { status: true };
  const lang = req.user?.preferredLanguage || "en";

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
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
 const lang= req.user?.preferredLanguage || "en";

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

