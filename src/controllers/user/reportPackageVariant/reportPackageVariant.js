const ReportPackageVariant = require("../../../models/reportPackageVariant");
const ReportPackage = require("../../../models/reportPackage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== GET ALL ======================
exports.getAllVariants = catchAsync(async (req, res) => {
  const {
    search,
    page,
    limit,
    reportPackage,
  } = req.query;

  const lang = req.user.preferredLanguage ||  "en";

  let query = { status : true };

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
  const { id } = req.params;

  const lang = req.user.preferredLanguage ||  "en";

  const variant = await ReportPackageVariant.findById(id).populate(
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