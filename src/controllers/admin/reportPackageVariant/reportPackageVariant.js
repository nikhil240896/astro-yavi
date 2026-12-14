const ReportPackageVariant = require("../../../models/reportPackageVariant");
const ReportPackage = require("../../../models/reportPackage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createVariant = catchAsync(async (req, res, next) => {
  const {
    reportPackage: reportPackageId,
    variantName,
    duration,
    pages,
    url,
    price,
    sellPrice,
    isDefault,
    status,
    lang = "en",
  } = req.body;

  if (!reportPackageId) {
    return next(new AppError("reportPackage is required", 400));
  }

  const packageExists = await ReportPackage.findById(reportPackageId);
  if (!packageExists) {
    return next(new AppError("ReportPackage not found", 404));
  }

  if (!url?.trim()) {
    return next(new AppError("url is required", 400));
  }
  if (price === undefined || sellPrice === undefined) {
    return next(new AppError("price and sellPrice are required", 400));
  }

  // Business rule: agar package hasVariants=false hai (single default report),
  // to usme sirf ek hi active variant allow karo
  if (!packageExists.hasVariants) {
    const existingActive = await ReportPackageVariant.findOne({
      reportPackage: reportPackageId,
      status: true,
    });
    if (existingActive) {
      return next(
        new AppError(
          "This report package does not support multiple variants. Update the existing variant instead.",
          400
        )
      );
    }
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const variantData = {
    reportPackage: reportPackageId,
    variantName: strToMap(variantName),
    duration: strToMap(duration),
    pages: pages || "10",
    url: url.trim(),
    price: Number(price),
    sellPrice: Number(sellPrice),
    isDefault: isDefault !== undefined ? isDefault : !packageExists.hasVariants,
    status: status !== undefined ? status : true,
  };

  const newVariant = await ReportPackageVariant.create(variantData);

  const flat = newVariant.toObject();
  flat.variantName = getLocalizedValue(newVariant.variantName, lang) || "";
  flat.duration = getLocalizedValue(newVariant.duration, lang) || "";

  res.status(201).json({
    status: true,
    message: "Variant created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ====================== UPDATE ======================
exports.updateVariant = catchAsync(async (req, res, next) => {
  const {
    variantName,
    duration,
    pages,
    url,
    price,
    sellPrice,
    isDefault,
    status,
    lang = "en",
  } = req.body;

  const variant = await ReportPackageVariant.findById(req.params.id);

  if (!variant) {
    return next(new AppError("Variant not found", 404));
  }

  const updateData = {};

  const updateMapField = (field, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    updateData[field] = new Map(variant[field] || []);
    updateData[field].set(lang, trimmed);
  };

  updateMapField("variantName", variantName);
  updateMapField("duration", duration);

  if (pages !== undefined) updateData.pages = pages;
  if (url !== undefined) updateData.url = url.trim();
  if (price !== undefined) updateData.price = Number(price);
  if (sellPrice !== undefined) updateData.sellPrice = Number(sellPrice);
  if (isDefault !== undefined) updateData.isDefault = isDefault;
  if (status !== undefined) updateData.status = status;

  const updatedVariant = await ReportPackageVariant.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  const flat = updatedVariant.toObject();
  flat.variantName = getLocalizedValue(updatedVariant.variantName, lang) || "";
  flat.duration = getLocalizedValue(updatedVariant.duration, lang) || "";

  res.status(200).json({
    status: true,
    message: "Variant updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ====================== GET ALL ======================
exports.getAllVariants = catchAsync(async (req, res) => {
  const {
    search,
    page,
    limit,
    lang = "en",
    reportPackage,
    status,
  } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  if (reportPackage) {
    query.reportPackage = reportPackage;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [{ "variantName.en": regex }, { "variantName.hi": regex }];
  }

  const {
    limit: l,
    skip,
    totalResult,
    totalPage,
  } = await pagination(page, limit, ReportPackageVariant, null, query);

  const variants = await ReportPackageVariant.find(query)
    .populate("reportPackage")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = variants.map((item) => {
    const obj = item.toObject();
    obj.variantName = getLocalizedValue(item.variantName, lang) || "";
    obj.duration = getLocalizedValue(item.duration, lang) || "";

    if (obj.reportPackage) {
      obj.reportPackage.title =
        getLocalizedValue(item.reportPackage.title, lang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Variants fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getVariant = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const variant = await ReportPackageVariant.findById(req.params.id).populate(
    "reportPackage"
  );

  if (!variant) {
    return next(new AppError("Variant not found", 404));
  }

  const obj = variant.toObject();
  obj.variantName = getLocalizedValue(variant.variantName, lang) || "";
  obj.duration = getLocalizedValue(variant.duration, lang) || "";

  if (obj.reportPackage) {
    obj.reportPackage.title =
      getLocalizedValue(variant.reportPackage.title, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Variant fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ====================== DELETE ======================
exports.deleteVariant = catchAsync(async (req, res, next) => {
  const variant = await ReportPackageVariant.findById(req.params.id);

  if (!variant) {
    return next(new AppError("Variant not found", 404));
  }

  variant.status = false;
  await variant.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Variant deleted successfully",
    data: null,
  });
});