const ReportSubType = require("../../../models/reportSubType");
const ReportPackage = require("../../../models/reportPackage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

const strToMap = (value, lang) =>
  value && String(value).trim()
    ? new Map([[lang, String(value).trim()]])
    : new Map();

const flatten = (doc, lang) => {
  const obj = doc.toObject();
  obj.title = getLocalizedValue(doc.title, lang) || "";
  obj.description = getLocalizedValue(doc.description, lang) || "";
  return obj;
};

// ====================== CREATE ======================
exports.createReportSubType = catchAsync(async (req, res, next) => {
  const {
    reportPackage,
    title,
    description,
    reportType,
    priority,
    status = true,
    lang = "en",
  } = req.body;

  if (!reportPackage) return next(new AppError("reportPackage is required", 400));
  if (!title?.trim()) return next(new AppError("title is required", 400));
  if (!reportType?.trim()) return next(new AppError("reportType is required", 400));

  const pkg = await ReportPackage.findById(reportPackage);
  if (!pkg) return next(new AppError("Report package not found", 404));

  if (!pkg.hasSubTypes) {
    return next(
      new AppError("This report package does not support subtypes (hasSubTypes is false)", 400)
    );
  }

  const exists = await ReportSubType.findOne({
    reportPackage,
    reportType: reportType.trim(),
  });
  if (exists) {
    return next(new AppError("This reportType already exists for this package", 400));
  }

  const subType = await ReportSubType.create({
    reportPackage,
    title: strToMap(title, lang),
    description: strToMap(description, lang),
    reportType: reportType.trim(),
    priority: Number(priority) || 1,
    status,
  });

  res.status(201).json({
    status: true,
    message: "Report subtype created successfully",
    data: flatten(subType, lang),
    usedLanguage: lang,
  });
});

// ====================== UPDATE ======================
exports.updateReportSubType = catchAsync(async (req, res, next) => {
  const { title, description, reportType, priority, status, lang = "en" } = req.body;

  const subType = await ReportSubType.findById(req.params.id);
  if (!subType) return next(new AppError("Report subtype not found", 404));

  const updateData = {};

  const updateMapField = (field, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    updateData[field] = new Map(subType[field] || []);
    updateData[field].set(lang, trimmed);
  };

  updateMapField("title", title);
  updateMapField("description", description);

  if (reportType !== undefined) updateData.reportType = reportType.trim();
  if (priority !== undefined) updateData.priority = Number(priority);
  if (status !== undefined) updateData.status = status;

  const updated = await ReportSubType.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    status: true,
    message: "Report subtype updated successfully",
    data: flatten(updated, lang),
    usedLanguage: lang,
  });
});

// ====================== GET ALL ======================
exports.getAllReportSubTypes = catchAsync(async (req, res) => {
  const { search, page, limit, lang = "en", reportPackage, status } = req.query;

  const query = { status: status !== undefined ? status === "true" : true };
  if (reportPackage) query.reportPackage = reportPackage;

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [{ "title.en": regex }, { "title.hi": regex }, { reportType: regex }];
  }

  const { limit: l, skip, totalResult, totalPage } = await pagination(
    page,
    limit,
    ReportSubType,
    null,
    query
  );

  const subTypes = await ReportSubType.find(query)
    .populate("reportPackage", "title reportType")
    .sort({ priority: 1, createdAt: 1 })
    .skip(skip)
    .limit(l);

  const data = subTypes.map((item) => {
    const obj = flatten(item, lang);
    if (obj.reportPackage) {
      obj.reportPackage.title = getLocalizedValue(item.reportPackage.title, lang) || "";
    }
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Report subtypes fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getReportSubType = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const subType = await ReportSubType.findById(req.params.id).populate(
    "reportPackage",
    "title reportType"
  );
  if (!subType) return next(new AppError("Report subtype not found", 404));

  const obj = flatten(subType, lang);
  if (obj.reportPackage) {
    obj.reportPackage.title = getLocalizedValue(subType.reportPackage.title, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Report subtype fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ====================== DELETE (soft) ======================
exports.deleteReportSubType = catchAsync(async (req, res, next) => {
  const subType = await ReportSubType.findById(req.params.id);
  if (!subType) return next(new AppError("Report subtype not found", 404));

  subType.status = false;
  await subType.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Report subtype deleted successfully",
    data: null,
  });
});