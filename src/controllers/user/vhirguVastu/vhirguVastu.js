
const VhirguVastu = require("../../../models/bhirguVastu");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");



// ====================== GET ALL ======================
exports.getAllVhirguVastu = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    
  } = req.query;
  const lang = req.user.preferredLang || "en";

  let query = {
    status: true, // Only fetch active items for users
  };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [{ "name.en": regex }, { "name.hi": regex }];
  }

 

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    VhirguVastu,
    null,
    query,
  );

  const vastus = await VhirguVastu.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = vastus.map((item) => {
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
    message: "Vhirgu Vastu items fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getVhirguVastu = catchAsync(async (req, res, next) => {
  const lang = req.user.preferredLang || "en";

  const vastu = await VhirguVastu.findById(req.params.id);
  if (!vastu) return next(new AppError("Vhirgu Vastu not found", 404));

  const obj = vastu.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(vastu.name, preferredLang) || "";
  obj.subTittle = getLocalizedValue(vastu.subTittle, preferredLang) || "";
  obj.description = getLocalizedValue(vastu.description, preferredLang) || "";
  obj.benefits = vastu.benefits?.get(preferredLang) || [];

  res.status(200).json({
    status: true,
    message: "Vhirgu Vastu fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


