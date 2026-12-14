const ReportCategory = require("../../../models/reportCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL (with nested packages -> variants) ======================
exports.getAllReportCategories = catchAsync(async (req, res) => {
  const { search, page, limit } = req.query;

  const lang = req.user.preferredLanguage ||  "en";

  let query = { status : true };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      { "shortTitle.en": regex },
      { key: regex },
    ];
  }

  const { limit: l, skip, totalResult, totalPage } = await pagination(
    page,
    limit,
    ReportCategory,
    null,
    query
  );

  const categories = await ReportCategory.find(query)
    .populate({
      path: "packages",
      match: { status: true },
      options: { sort: { priority: 1 } },
      populate: {
        path: "variants",
        match: { status: true },
      },
    })
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = categories.map((cat) => {
    const obj = cat.toObject();
    obj.title = getLocalizedValue(cat.title, lang) || "";
    obj.shortTitle = getLocalizedValue(cat.shortTitle, lang) || "";
    obj.description = getLocalizedValue(cat.description, lang) || "";

    obj.packages = (obj.packages || []).map((pkg) => ({
      ...pkg,
      title: getLocalizedValue(pkg.title, lang) || "",
      shortTitle: getLocalizedValue(pkg.shortTitle, lang) || "",
      description: getLocalizedValue(pkg.description, lang) || "",
      variants: (pkg.variants || []).map((v) => ({
        ...v,
        variantName: getLocalizedValue(v.variantName, lang) || "",
        duration: getLocalizedValue(v.duration, lang) || "",
      })),
    }));

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Report categories fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getReportCategory = catchAsync(async (req, res, next) => {

  const { id } = req.params;

  const lang = req.user.preferredLanguage ||  "en";

  const category = await ReportCategory.findById(id).populate({
    path: "packages",
    match: { status: true },
    populate: { path: "variants", match: { status: true } },
  });

  if (!category) {
    return next(new AppError("Report category not found", 404));
  }

  const obj = category.toObject();
  obj.title = getLocalizedValue(category.title, lang) || "";
  obj.shortTitle = getLocalizedValue(category.shortTitle, lang) || "";
  obj.description = getLocalizedValue(category.description, lang) || "";

  obj.packages = (obj.packages || []).map((pkg) => ({
    ...pkg,
    title: getLocalizedValue(pkg.title, lang) || "",
    shortTitle: getLocalizedValue(pkg.shortTitle, lang) || "",
    description: getLocalizedValue(pkg.description, lang) || "",
    variants: (pkg.variants || []).map((v) => ({
      ...v,
      variantName: getLocalizedValue(v.variantName, lang) || "",
      duration: getLocalizedValue(v.duration, lang) || "",
    })),
  }));

  res.status(200).json({
    status: true,
    message: "Report category fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});