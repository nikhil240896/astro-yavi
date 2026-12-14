const ReportSubType = require("../../../models/reportSubType");
const ReportPackage = require("../../../models/reportPackage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


const flatten = (doc, lang) => {
  const obj = doc.toObject();
  obj.title = getLocalizedValue(doc.title, lang) || "";
  obj.description = getLocalizedValue(doc.description, lang) || "";
  return obj;
};

// ====================== GET ALL ======================
exports.getAllReportSubTypes = catchAsync(async (req, res) => {
  const { search, page, limit, lang = "en", reportPackage } = req.query;

  const query = { status: true };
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