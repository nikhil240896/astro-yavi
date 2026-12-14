// controllers/botSpecialityController.js
const BotSpeciality = require("../../../models/botSpeciality");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");



exports.getAllBotSpecialities = catchAsync(async (req, res) => {
  const { search, status, page: currentPage, limit: currentLimit, lang } = req.query;

  const preferredLang = lang || "en";

  let query = { status: status !== undefined ? status === "true" : true };

  if (search && search.trim()) {
    query[`name.${preferredLang}`] = { $regex: search.trim(), $options: "i" };
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    BotSpeciality,
    null,
    query,
  );

  const specialities = await BotSpeciality.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const responseData = specialities.map((spec) => {
    const obj = spec.toObject();
    obj.name = getLocalizedValue(spec.name, preferredLang);
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Bot specialities fetched successfully",
    data: responseData,
    usedLanguage: preferredLang,
  });
});


exports.getBotSpeciality = catchAsync(async (req, res, next) => {
  const { lang } = req.query;
  const preferredLang = lang || "en";

  const speciality = await BotSpeciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Bot speciality not found", 404));
  }

  const response = speciality.toObject();
  response.name = getLocalizedValue(speciality.name, preferredLang);

  res.status(200).json({
    status: true,
    message: "Bot speciality fetched successfully",
    data: response,
    usedLanguage: preferredLang,
  });
});