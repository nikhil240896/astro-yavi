const ReportPackage = require("../../../models/reportPackage");
const ReportCategory = require("../../../models/reportCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== GET ALL ======================
exports.getAllReportPackages = catchAsync(async (req, res) => {

  const {
    search,
    page,
    limit,
    status,
    isPopular,
    category,
  } = req.query;

  const lang = req.user.preferredLanguage || "en";

  let query = { status: true };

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
      obj.category.description =
        getLocalizedValue(pkg.category.description, lang) || "";
    }

    obj.variants = (obj.variants || []).map((v) => ({
      ...v,
      variantName: getLocalizedValue(v.variantName, lang) || "",
      duration: getLocalizedValue(v.duration, lang) || "",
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
  const { id } = req.params;

  const lang = req.user.preferredLanguage || "en";

  const reportPackage = await ReportPackage.findById(id)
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
    obj.category.description =
      getLocalizedValue(reportPackage.category.description, lang) || "";
  }

  obj.variants = (obj.variants || []).map((v) => ({
    ...v,
    variantName: getLocalizedValue(v.variantName, lang) || "",
    duration: getLocalizedValue(v.duration, lang) || "",
  }));

  res.status(200).json({
    status: true,
    message: "Report package fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});