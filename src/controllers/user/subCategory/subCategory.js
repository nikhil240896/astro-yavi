const SubCategory = require("../../../models/subCategory"); // adjust path
const Category = require("../../../models/category");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== GET ALL ======================
exports.getAllSubCategories = catchAsync(async (req, res) => {
  const {
    search,
    category, // filter by parent category
    page: currentPage,
    limit: currentLimit,
    lang = "hi",
    status,
  } = req.query;

  let query = {
    status: status !== undefined ? status === "true" : true,
  };

  if (category) {
    query.category = category;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
      { "title.en": regex },
      { "title.hi": regex },
      { "badge.en": regex },
      { "badge.hi": regex },
      // Add more languages if needed
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    SubCategory,
    null,
    query
  );

  const subCategories = await SubCategory.find(query)
    .populate("category", "name title") // optional: populate parent
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = subCategories.map((item) => {
    const obj = item.toObject();

    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.title = getLocalizedValue(item.title, preferredLang) || "";
    obj.description = getLocalizedValue(item.description, preferredLang) || "";
    obj.badge = getLocalizedValue(item.badge, preferredLang) || "";

    obj.tags = (item.tags || []).map((tag) => ({
      name: getLocalizedValue(tag.name, preferredLang) || "",
    }));

    // Also localize populated category if exists
    if (obj.category && typeof obj.category === "object") {
      obj.category.name =
        getLocalizedValue(obj.category.name, preferredLang) || "";
      obj.category.title =
        getLocalizedValue(obj.category.title, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "SubCategories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET BY CATEGORY (No Pagination) ======================
exports.getSubCategoriesByCategory = catchAsync(async (req, res, next) => {
  const { categoryId } = req.params;
  const { lang = "en" } = req.query;

  if (!categoryId) {
    return next(new AppError("Category ID is required", 400));
  }

  // Check if category exists
  const categoryExists = await Category.findById(categoryId);
  if (!categoryExists) {
    return next(new AppError("Category not found", 404));
  }

  let query = { category: categoryId, status: true };

  const subCategories = await SubCategory.find(query)
    .populate("category", "name title")
    .sort({ priority: 1, createdAt: -1 });

  const preferredLang = lang || "en";

  const flattened = subCategories.map((item) => {
    const obj = item.toObject();

    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.title = getLocalizedValue(item.title, preferredLang) || "";
    obj.description = getLocalizedValue(item.description, preferredLang) || "";
    obj.badge = getLocalizedValue(item.badge, preferredLang) || "";

    // obj.tags = (item.tags || []).map((tag) => ({
    //   name: getLocalizedValue(tag, preferredLang) || "",
    // }));

    obj.tags = item.tags?.get(preferredLang) || [];

    // Localize populated category
    if (obj.category && typeof obj.category === "object") {
      obj.category.name =
        getLocalizedValue(obj.category.name, preferredLang) || "";
      obj.category.title =
        getLocalizedValue(obj.category.title, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "SubCategories fetched successfully",
    totalResult: flattened.length,
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getSubCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const subCategory = await SubCategory.findById(req.params.id).populate(
    "category",
    "name title"
  );

  if (!subCategory) {
    return next(new AppError("SubCategory not found", 404));
  }

  const preferredLang = lang || "en";
  const obj = subCategory.toObject();

  obj.name = getLocalizedValue(subCategory.name, preferredLang) || "";
  obj.title = getLocalizedValue(subCategory.title, preferredLang) || "";
  obj.description =
    getLocalizedValue(subCategory.description, preferredLang) || "";
  obj.badge = getLocalizedValue(subCategory.badge, preferredLang) || "";

  // obj.tags = (subCategory.tags || []).map((tag) => ({
  //   name: getLocalizedValue(tag.name, preferredLang) || "",
  // }));

  obj.tags = subCategory.tags?.get(preferredLang) || [];

  if (obj.category && typeof obj.category === "object") {
    obj.category.name =
      getLocalizedValue(obj.category.name, preferredLang) || "";
    obj.category.title =
      getLocalizedValue(obj.category.title, preferredLang) || "";
  }

  res.status(200).json({
    status: true,
    message: "SubCategory fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});