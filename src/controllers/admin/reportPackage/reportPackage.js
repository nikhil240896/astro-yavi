const ReportPackage = require("../../../models/reportPackage");
const ReportCategory = require("../../../models/reportCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");



const parseBenefits = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((b) => String(b).trim()).filter(Boolean);
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map((b) => String(b).trim()).filter(Boolean);
  } catch (e) {
    // not JSON, fall through to comma-split
  }
  return String(value)
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean);
};



// ====================== CREATE ======================
exports.createReportPackage = catchAsync(async (req, res, next) => {
  const {
    category,
    title,
    shortTitle,
    description,
    benefits,
    reportType,
    hasVariants = false,
    priority,
    status = true,
    isPopular,
    lang = "en",
  } = req.body;

  if (!category) {
    return next(new AppError("category is required", 400));
  }
  if (!title?.trim()) {
    return next(new AppError("Title is required", 400));
  }
  if (!reportType?.trim()) {
    return next(new AppError("reportType is required", 400));
  }

  const categoryExists = await ReportCategory.findById(category);
  if (!categoryExists) {
    return next(new AppError("Category not found", 404));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const packageData = {
    category,
    title: strToMap(title),
    shortTitle: strToMap(shortTitle),
    description: strToMap(description),
    benefits: parseBenefits(benefits),
    reportType: reportType.trim(),
    hasVariants,
    priority: Number(priority) || 1,
    status,
    isPopular,
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      packageData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
      cleanupPaths.thumbImage = packageData.thumbImage;
    } else {
      return next(new AppError("thumbImage is required", 400));
    }

    const newPackage = await ReportPackage.create(packageData);

    const flat = newPackage.toObject();
    const responseLang = lang || "en";

    flat.title = getLocalizedValue(newPackage.title, responseLang) || "";
    flat.shortTitle = getLocalizedValue(newPackage.shortTitle, responseLang) || "";
    flat.description = getLocalizedValue(newPackage.description, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Report package created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});

// ====================== UPDATE ======================
exports.updateReportPackage = catchAsync(async (req, res, next) => {
  const {
    category,
    title,
    shortTitle,
    description,
    benefits,
    reportType,
    hasVariants,
    priority,
    status,
    isPopular,
    lang = "en",
  } = req.body;

  const packageId = req.params.id;
  const reportPackage = await ReportPackage.findById(packageId);

  if (!reportPackage) {
    return next(new AppError("Report package not found", 404));
  }

  if (category) {
    const categoryExists = await ReportCategory.findById(category);
    if (!categoryExists) {
      return next(new AppError("Category not found", 404));
    }
  }

  const packageData = {};

  const updateMapField = (field, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    packageData[field] = new Map(reportPackage[field] || []);
    packageData[field].set(lang, trimmed);
  };

  updateMapField("title", title);
  updateMapField("shortTitle", shortTitle);
  updateMapField("description", description);

  if (category !== undefined) packageData.category = category;
  if (reportType !== undefined) packageData.reportType = reportType.trim();
  if (hasVariants !== undefined) packageData.hasVariants = hasVariants;
  if (priority !== undefined) packageData.priority = Number(priority);
  if (status !== undefined) packageData.status = status;
  if (isPopular !== undefined) packageData.isPopular = isPopular;

  if (benefits !== undefined) {
    packageData.benefits = parseBenefits(benefits);
  }

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.thumbImage[0].cdnUrl;
      packageData.thumbImage = newUrl;
      newImagePaths.thumbImage = newUrl;

      if (reportPackage.thumbImage) {
        oldImagePaths.thumbImage = reportPackage.thumbImage;
      }
    }

    const updatedPackage = await ReportPackage.findByIdAndUpdate(
      packageId,
      packageData,
      { new: true, runValidators: true }
    );

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );

    const flat = updatedPackage.toObject();
    const responseLang = lang || "en";

    flat.title = getLocalizedValue(updatedPackage.title, responseLang) || "";
    flat.shortTitle = getLocalizedValue(updatedPackage.shortTitle, responseLang) || "";
    flat.description = getLocalizedValue(updatedPackage.description, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Report package updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});

// ====================== GET ALL ======================
exports.getAllReportPackages = catchAsync(async (req, res) => {
  const {
    search,
    page,
    limit,
    lang = "en",
    status,
    isPopular,
    category,
  } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  if (category) {
    query.category = category;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      { "shortTitle.en": regex },
      { reportType: regex },
    ];
  }

  if (status !== undefined && status !== "") {
    query.status = status === "true" || status === true;
  }

  if (isPopular !== undefined && isPopular !== "") {
    query.isPopular = isPopular === "true" || isPopular === true;
  }

  const { limit: l, skip, totalResult, totalPage } = await pagination(
    page,
    limit,
    ReportPackage,
    null,
    query
  );

  const packages = await ReportPackage.find(query)
    .populate("category")
    .populate({ path: "subTypes", match: { status: true } })
    .populate({ path: "variants", match: { status: true } })
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = packages.map((pkg) => {
    const obj = pkg.toObject();
    obj.title = getLocalizedValue(pkg.title, lang) || "";
    obj.shortTitle = getLocalizedValue(pkg.shortTitle, lang) || "";
    obj.description = getLocalizedValue(pkg.description, lang) || "";

    if (obj.category) {
      obj.category.title = getLocalizedValue(pkg.category.title, lang) || "";
      obj.category.shortTitle =
        getLocalizedValue(pkg.category.shortTitle, lang) || "";
    }

    obj.variants = (obj.variants || []).map((v) => ({
      ...v,
      variantName: getLocalizedValue(v.variantName, lang) || "",
      duration: getLocalizedValue(v.duration, lang) || "",
    }));

    obj.subTypes = (obj.subTypes || []).map((s) => ({
      ...s,
      title: getLocalizedValue(s.title, lang) || "",
      description: getLocalizedValue(s.description, lang) || "",
    }));

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Report packages fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getReportPackage = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const reportPackage = await ReportPackage.findById(req.params.id)
    .populate("category")
    .populate({ path: "subTypes", match: { status: true } })
    .populate({ path: "variants", match: { status: true } });

  if (!reportPackage) {
    return next(new AppError("Report package not found", 404));
  }

  const obj = reportPackage.toObject();

  obj.title = getLocalizedValue(reportPackage.title, lang) || "";
  obj.shortTitle = getLocalizedValue(reportPackage.shortTitle, lang) || "";
  obj.description = getLocalizedValue(reportPackage.description, lang) || "";

  if (obj.category) {
    obj.category.title =
      getLocalizedValue(reportPackage.category.title, lang) || "";
    obj.category.shortTitle =
      getLocalizedValue(reportPackage.category.shortTitle, lang) || "";
  }

  obj.variants = (obj.variants || []).map((v) => ({
    ...v,
    variantName: getLocalizedValue(v.variantName, lang) || "",
    duration: getLocalizedValue(v.duration, lang) || "",
  }));

  obj.subTypes = (obj.subTypes || []).map((s) => ({
    ...s,
    title: getLocalizedValue(s.title, lang) || "",
    description: getLocalizedValue(s.description, lang) || "",
  }));

  res.status(200).json({
    status: true,
    message: "Report package fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ====================== DELETE ======================
exports.deleteReportPackage = catchAsync(async (req, res, next) => {
  const reportPackage = await ReportPackage.findById(req.params.id);

  if (!reportPackage) {
    return next(new AppError("Report package not found", 404));
  }

  reportPackage.status = false;
  await reportPackage.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Report package deleted successfully",
    data: null,
  });
});