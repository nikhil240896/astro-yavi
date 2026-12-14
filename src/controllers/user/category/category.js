const Category = require("../../../models/category"); // adjust path as needed
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");






// ====================== GET ALL ======================
exports.getAllCategories = catchAsync(async (req, res) => {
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
      // Add more languages if needed
    ];
  }

  // if (status !== undefined) {
  //   query.status = status === "true" || status === true;
  // }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Category,
    null,
    query
  );

  const categories = await Category.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = categories.map((cat) => {
    const obj = cat.toObject();
    obj.name = getLocalizedValue(cat.name, preferredLang) || "";
    obj.title = getLocalizedValue(cat.title, preferredLang) || "";
    obj.description = getLocalizedValue(cat.description, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Categories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


// ====================== GET ONE ======================
exports.getCategory = catchAsync(async (req, res, next) => {
  const lang = req.user?.preferredLanguage || "en";
  const category = await Category.findById(req.params.id);

  if (!category) return next(new AppError("Category not found", 404));

  const obj = category.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(category.name, preferredLang) || "";
  obj.title = getLocalizedValue(category.title, preferredLang) || "";
  obj.description = getLocalizedValue(category.description, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Category fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


