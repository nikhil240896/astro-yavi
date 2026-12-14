const Speciality = require("../../../models/speciality");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.createSpeciality = catchAsync(async (req, res, next) => {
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

  // Language code validation (optional – tum chaaho to remove kar sakte ho)
  const validLanguages = ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"];
  if (!validLanguages.includes(trimmedLang)) {
    return next(
      new AppError(
        `Invalid language code. Allowed: ${validLanguages.join(", ")}`,
        400,
      ),
    );
  }

  const nameMap = new Map();
  nameMap.set(trimmedLang, name.trim());

  const existing = await Speciality.findOne({
    [`name.${trimmedLang}`]: { $regex: `^${name.trim()}$`, $options: "i" },
  });

  if (existing) {
    return next(
      new AppError(
        `Speciality name already exists in ${trimmedLang.toUpperCase()}`,
        400,
      ),
    );
  }

  const specialityData = {
    name: nameMap,
    status: status !== undefined ? Boolean(status) : true,
  };

  const newSpeciality = await Speciality.create(specialityData);

  // Response mein flattened name dikhao (jo language bheja usi ka)
  const response = newSpeciality.toObject();
  response.name = getLocalizedValue(newSpeciality.name, trimmedLang);

  res.status(201).json({
    status: true,
    message: "Speciality created successfully",
    data: response,
  });
});

exports.getAllSpecialities = catchAsync(async (req, res) => {
  const { search, status, page: currentPage, limit: currentLimit, lang } = req.query;

  const preferredLang = lang || "en";

  let query = { status: status !== undefined ? status === "true" : true };

  if (search) {
    query.$or = [
      { "name.en": { $regex: search, $options: "i" } },
      { "name.hi": { $regex: search, $options: "i" } },
      { "name.pa": { $regex: search, $options: "i" } },
      // add more if you support many languages
    ];
  }

  if (status !== undefined && status !== "") {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Speciality,
    null,
    query,
  );

  const specialities = await Speciality.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // Flatten name using shared helper
  const responseData = specialities.map((spec) => {
    const obj = spec.toObject();
    obj.name = getLocalizedValue(spec.name, preferredLang);
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Specialities fetched successfully",
    data: responseData,
    usedLanguage: preferredLang,
  });
});

exports.getSpeciality = catchAsync(async (req, res, next) => {
  const { lang } = req.query;
  const preferredLang = lang || "en";

  const speciality = await Speciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Speciality not found", 404));
  }

  const response = speciality.toObject();
  response.name = getLocalizedValue(speciality.name, preferredLang);

  res.status(200).json({
    status: true,
    message: "Speciality fetched successfully",
    data: response,
    usedLanguage: preferredLang,
  });
});

exports.updateSpeciality = catchAsync(async (req, res, next) => {
  const { name, status, lang } = req.body;

  const speciality = await Speciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Speciality not found", 404));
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

    // Uniqueness check (optional improvement)
    // You can skip or make it more sophisticated

    updateData.name = nameMap;
  }

  if (status !== undefined) {
    updateData.status =status;
  }

  const updatedSpeciality = await Speciality.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true },
  );

  const response = updatedSpeciality.toObject();
  response.name = getLocalizedValue(updatedSpeciality.name, "en"); // admin view

  res.status(200).json({
    status: true,
    message: "Speciality updated successfully",
    data: response,
  });
});

exports.deleteSpeciality = catchAsync(async (req, res, next) => {
  const speciality = await Speciality.findById(req.params.id);

  if (!speciality) {
    return next(new AppError("Speciality not found", 404));
  }

  // await Speciality.findByIdAndDelete(req.params.id);
  speciality.status = false;
  await speciality.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Speciality deleted successfully",
    data: null,
  });
});
