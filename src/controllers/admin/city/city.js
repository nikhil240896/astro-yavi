const City = require("../../../models/city");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createCity = catchAsync(async (req, res, next) => {
  const {
    name,
    status = true,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("City name is required", 400));
  }

  const trimmedName = String(name).trim();

  // Check if city with same name already exists in this language
  const existingCity = await City.findOne({
    [`name.${lang}`]: { $regex: `^${trimmedName}$`, $options: "i" },
  });

  if (existingCity) {
    return next(new AppError("City with this name already exists", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const cityData = {
    name: strToMap(name),
    status: Boolean(status),
  };

  const newCity = await City.create(cityData);

  // Flatten response
  const responseLang = lang || "en";
  const flat = newCity.toObject();

  flat.name = getLocalizedValue(newCity.name, responseLang) || "";

  res.status(201).json({
    status: true,
    message: "City created successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== UPDATE ======================
exports.updateCity = catchAsync(async (req, res, next) => {
  const {
    name,
    status,
    lang = "en",
  } = req.body;

  const cityId = req.params.id;

  const city = await City.findById(cityId);
  if (!city) return next(new AppError("City not found", 404));

  const cityData = {};

  // Helper to update Map fields
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    cityData[fieldName] = new Map(city[fieldName] || []);
    cityData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);

  if (status !== undefined) cityData.status = Boolean(status);

  const updatedCity = await City.findByIdAndUpdate(
    cityId,
    cityData,
    { new: true, runValidators: true }
  );

  const responseLang = lang || "en";
  const flat = updatedCity.toObject();

  flat.name = getLocalizedValue(updatedCity.name, responseLang) || "";

  res.status(200).json({
    status: true,
    message: "City updated successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== GET ALL ======================
exports.getAllCities = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, lang = "en", status } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    City,
    null,
    query
  );

  const cities = await City.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = cities.map((city) => {
    const obj = city.toObject();
    obj.name = getLocalizedValue(city.name, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Cities fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getCity = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const city = await City.findById(req.params.id);

  if (!city) return next(new AppError("City not found", 404));

  const obj = city.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(city.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "City fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteCity = catchAsync(async (req, res, next) => {
  const city = await City.findById(req.params.id);

  if (!city) return next(new AppError("City not found", 404));

  await City.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "City deleted successfully",
    data: null,
  });
});