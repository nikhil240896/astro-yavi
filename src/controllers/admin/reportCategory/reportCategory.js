const ReportCategory = require("../../../models/reportCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createReportCategory = catchAsync(async (req, res, next) => {
  const {
    key,
    title,
    shortTitle,
    description,
    priority,
    status = true,
    hasSubtypes = false,
    lang = "en",
  } = req.body;

  if (!key?.trim()) {
    return next(new AppError("key is required", 400));
  }
  if (!title?.trim()) {
    return next(new AppError("Title is required", 400));
  }

  const existing = await ReportCategory.findOne({ key: key.trim() });
  if (existing) {
    return next(new AppError("Category with this key already exists", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const categoryData = {
    key: key.trim(),
    title: strToMap(title),
    shortTitle: strToMap(shortTitle),
    description: strToMap(description),
    priority: Number(priority) || 1,
    status,
    hasSubtypes,
  };

  const cleanupPaths = {};

  try {
    // if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
    //   categoryData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
    //   cleanupPaths.thumbImage = categoryData.thumbImage;
    // } else {
    //   return next(new AppError("thumbImage is required", 400));
    // }

    const newCategory = await ReportCategory.create(categoryData);

    const flat = newCategory.toObject();
    const responseLang = lang || "en";

    flat.title = getLocalizedValue(newCategory.title, responseLang) || "";
    flat.shortTitle = getLocalizedValue(newCategory.shortTitle, responseLang) || "";
    flat.description = getLocalizedValue(newCategory.description, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Report category created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    // await Promise.all(
    //   Object.values(cleanupPaths)
    //     .flat()
    //     .map((p) => deleteOldFiles(p).catch(console.error))
    // );
    return next(err);
  }
});

// ====================== UPDATE ======================
exports.updateReportCategory = catchAsync(async (req, res, next) => {
  const {
    title,
    shortTitle,
    description,
    priority,
    status,
    hasSubtypes,
    lang = "en",
  } = req.body;

  const categoryId = req.params.id;
  const category = await ReportCategory.findById(categoryId);

  if (!category) {
    return next(new AppError("Report category not found", 404));
  }

  const categoryData = {};

  const updateMapField = (field, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    categoryData[field] = new Map(category[field] || []);
    categoryData[field].set(lang, trimmed);
  };

  updateMapField("title", title);
  updateMapField("shortTitle", shortTitle);
  updateMapField("description", description);

  if (priority !== undefined) categoryData.priority = Number(priority);
  if (status !== undefined) categoryData.status = status;
  if (hasSubtypes !== undefined) categoryData.hasSubtypes = hasSubtypes;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    // if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
    //   const newUrl = req.uploadedFiles.thumbImage[0].cdnUrl;
    //   categoryData.thumbImage = newUrl;
    //   newImagePaths.thumbImage = newUrl;

    //   if (category.thumbImage) {
    //     oldImagePaths.thumbImage = category.thumbImage;
    //   }
    // }

    const updatedCategory = await ReportCategory.findByIdAndUpdate(
      categoryId,
      categoryData,
      { new: true, runValidators: true }
    );

    // await Promise.all(
    //   Object.values(oldImagePaths)
    //     .flat()
    //     .map((p) => deleteOldFiles(p).catch(console.error))
    // );

    const flat = updatedCategory.toObject();
    const responseLang = lang || "en";

    flat.title = getLocalizedValue(updatedCategory.title, responseLang) || "";
    flat.shortTitle = getLocalizedValue(updatedCategory.shortTitle, responseLang) || "";
    flat.description = getLocalizedValue(updatedCategory.description, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Report category updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    // await Promise.all(
    //   Object.values(newImagePaths)
    //     .flat()
    //     .map((p) => deleteOldFiles(p).catch(console.error))
    // );
    return next(err);
  }
});

// ====================== GET ALL (with nested packages -> variants) ======================
exports.getAllReportCategories = catchAsync(async (req, res) => {
  const { search, page, limit, lang = "en", status } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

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
  const { lang = "en" } = req.query;

  const category = await ReportCategory.findById(req.params.id).populate({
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

// ====================== DELETE ======================
exports.deleteReportCategory = catchAsync(async (req, res, next) => {
  const category = await ReportCategory.findById(req.params.id);

  if (!category) {
    return next(new AppError("Report category not found", 404));
  }

  category.status = false;
  await category.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Report category deleted successfully",
    data: null,
  });
});