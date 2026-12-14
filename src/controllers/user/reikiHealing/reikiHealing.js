




const ReikiHealing = require("../../../models/reikiHealing");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

exports.getAllReikiHealings = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
   
  } = req.query;

  const lang = req.user.preferredLanguage || "en";

  let query = {
    status: true,
  };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [{ "name.en": regex }, { "name.hi": regex }];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ReikiHealing,
    null,
    query,
  );

  const reikis = await ReikiHealing.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = reikis.map((item) => {
    const obj = item.toObject();
    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.subTittle = getLocalizedValue(item.subTittle, preferredLang) || "";
    obj.description = getLocalizedValue(item.description, preferredLang) || "";
    obj.benefits = item.benefits?.get(preferredLang) || [];
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Reiki Healings fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getReikiHealing = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const reiki = await ReikiHealing.findById(req.params.id);

  if (!reiki) return next(new AppError("Reiki Healing not found", 404));

  const obj = reiki.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(reiki.name, preferredLang) || "";
  obj.subTittle = getLocalizedValue(reiki.subTittle, preferredLang) || "";
  obj.description = getLocalizedValue(reiki.description, preferredLang) || "";
  obj.benefits = reiki.benefits?.get(preferredLang) || [];

  res.status(200).json({
    status: true,
    message: "Reiki Healing fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});