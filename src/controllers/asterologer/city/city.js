const City = require("../../../models/city");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL ======================
exports.getAllCities = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit } = req.query;

  let query = { status: true };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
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

  const preferredLang = req.user.preferredLanguage || "en";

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