const Spirtual = require("../../../models/spirtual");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL SPIRTUAL ITEMS (Admin) ======================
// ====================== GET ALL SPIRTUAL ITEMS (Admin) ======================
exports.getAllSpirtualItems = catchAsync(async (req, res) => {
  const {
    page: currentPage,
    limit: currentLimit,
    astrologer,
  } = req.query;

  const lang = req.user.preferredLanguage || "en";

  let query = {};
  if (astrologer) query.astrologer = astrologer;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Spirtual,
    null,
    query,
  );

  const items = await Spirtual.find(query)
    .populate("astrologer", "name displayName profileImage")
    .populate("product", "-specification")
    .populate("pooja", "-astrologer")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const formatted = items.map((item) => {
    const obj = item.toObject();

    // Main fields
    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.skill = item.skill?.get(preferredLang) || [];

    // Astrologer Translation
    if (obj.astrologer) {
      obj.astrologer.name =
        getLocalizedValue(item.astrologer?.name, preferredLang) || "";
      obj.astrologer.displayName =
        getLocalizedValue(item.astrologer?.displayName, preferredLang) || "";
    }

    // Product Translation
    if (obj.product) {
      obj.product.name =
        getLocalizedValue(item.product?.name, preferredLang) || "";
      obj.product.benefits =
        getLocalizedValue(item.product?.benefits, preferredLang) || "";
      obj.product.description =
        getLocalizedValue(item.product?.description, preferredLang) || "";
    }

    // Pooja Translation
    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(item.pooja?.name, preferredLang) || "";
      obj.pooja.shortDescription =
        getLocalizedValue(item.pooja?.shortDescription, preferredLang) || "";
      obj.pooja.about =
        getLocalizedValue(item.pooja?.about, preferredLang) || "";
      obj.pooja.purpose =
        getLocalizedValue(item.pooja?.purpose, preferredLang) || "";
      obj.pooja.benefits = item.pooja?.benefits?.get?.(preferredLang) || [];
      obj.pooja.poojaType = item.poojaType || "online";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "All Spirtual items fetched successfully",
    data: formatted,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE SPIRTUAL ======================
exports.getSpirtual = catchAsync(async (req, res, next) => {
  const lang = req.user.preferredLanguage || "en";

  const item = await Spirtual.findById(req.params.id)
    .populate("astrologer", "name displayName profileImage")
    .populate("product", "-specification")
    .populate("pooja", "-astrologer");

  if (!item) return next(new AppError("Spirtual item not found", 404));

  const obj = item.toObject();
  const preferredLang = lang || "en";

  // Main fields
  obj.name = getLocalizedValue(item.name, preferredLang) || "";
  obj.skill = item.skill?.get(preferredLang) || [];

  // Astrologer
  if (obj.astrologer) {
    obj.astrologer.name =
      getLocalizedValue(item.astrologer?.name, preferredLang) || "";
    obj.astrologer.displayName =
      getLocalizedValue(item.astrologer?.displayName, preferredLang) || "";
  }

  // Product
  if (obj.product) {
    obj.product.name =
      getLocalizedValue(item.product?.name, preferredLang) || "";
    obj.product.benefits =
      getLocalizedValue(item.product?.benefits, preferredLang) || "";
    obj.product.description =
      getLocalizedValue(item.product?.description, preferredLang) || "";
  }

  // Pooja
  if (obj.pooja) {
    obj.pooja.name = getLocalizedValue(item.pooja?.name, preferredLang) || "";
    obj.pooja.shortDescription =
      getLocalizedValue(item.pooja?.shortDescription, preferredLang) || "";
    obj.pooja.about = getLocalizedValue(item.pooja?.about, preferredLang) || "";
    obj.pooja.purpose =
      getLocalizedValue(item.pooja?.purpose, preferredLang) || "";
    obj.pooja.benefits = item.pooja?.benefits?.get?.(preferredLang) || [];
  }

  res.status(200).json({
    status: true,
    message: "Spirtual item fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});
