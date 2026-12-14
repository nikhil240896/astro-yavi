// controllers/botSpecialityController.js
const BotSpeciality = require("../../../models/botSpeciality");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.createBotSpeciality = catchAsync(async (req, res, next) => {
  const { name, status, lang = "en" } = req.body;

  if (!name || typeof name !== "string" || !name.trim()) {
    return next(
      new AppError("Valid speciality name is required (string)", 400),
    );
  }

  if (!lang || typeof lang !== "string" || lang.trim() === "") {
    return next(
      new AppError("Language code is required (e.g. 'hi', 'en')", 400),
    );
  }

  const trimmedLang = lang.trim().toLowerCase();

  // const validLanguages = ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"];
  // if (!validLanguages.includes(trimmedLang)) {
  //   return next(
  //     new AppError(
  //       `Invalid language code. Allowed: ${validLanguages.join(", ")}`,
  //       400,
  //     ),
  //   );
  // }

  const nameMap = new Map();
  nameMap.set(trimmedLang, name.trim());

  const existing = await BotSpeciality.findOne({
    [`name.${trimmedLang}`]: { $regex: `^${name.trim()}$`, $options: "i" },
  });

  if (existing) {
    return next(
      new AppError(
        `Bot speciality name already exists in ${trimmedLang.toUpperCase()}`,
        400,
      ),
    );
  }

  const specialityData = {
    name: nameMap,
    status: status !== undefined ? Boolean(status) : true,
  };

  const newSpeciality = await BotSpeciality.create(specialityData);

  const response = newSpeciality.toObject();
  response.name = getLocalizedValue(newSpeciality.name, trimmedLang);

  res.status(201).json({
    status: true,
    message: "Bot speciality created successfully",
    data: response,
  });
});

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

exports.updateBotSpeciality = catchAsync(async (req, res, next) => {
  const { name, status, lang } = req.body;

  const speciality = await BotSpeciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Bot speciality not found", 404));
  }

  const updateData = {};

  if (name !== undefined) {
    const targetLang = lang || "en";

    const nameMap =
      speciality.name instanceof Map ? new Map(speciality.name) : new Map();

    if (typeof name === "string") {
      nameMap.set(targetLang, name.trim());
    } else if (typeof name === "object" && !Array.isArray(name)) {
      Object.entries(name).forEach(([l, val]) => {
        if (val && typeof val === "string") nameMap.set(l, val.trim());
      });
    }

    updateData.name = nameMap;
  }

  if (status !== undefined) {
    updateData.status = Boolean(status);
  }

  const updatedSpeciality = await BotSpeciality.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true },
  );

  const response = updatedSpeciality.toObject();
  response.name = getLocalizedValue(updatedSpeciality.name, "en");

  res.status(200).json({
    status: true,
    message: "Bot speciality updated successfully",
    data: response,
  });
});

exports.deleteBotSpeciality = catchAsync(async (req, res, next) => {
  const speciality = await BotSpeciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Bot speciality not found", 404));
  }

  speciality.status = false;
  await speciality.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Bot speciality deleted successfully",
    data: null,
  });
});