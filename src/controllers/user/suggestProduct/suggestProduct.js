const SuggestedProduct = require("../../../models/suggestedProduct");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== HELPER: Localize Item based on Model ======================
const localizeItem = (item, onModel, preferredLang) => {
  if (!item) return item;

  // ── Common fields (all models) ──
  if (item.name instanceof Map) {
    item.name = item.name.get(preferredLang) || item.name.get("en") || "";
  }
  if (item.description instanceof Map) {
    item.description =
      item.description.get(preferredLang) ||
      item.description.get("en") ||
      "";
  }

  // ── Benefits: Map<lang, Array<String>> — all models ──
  if (item.benefits instanceof Map) {
    item.benefits =
      item.benefits.get(preferredLang) || item.benefits.get("en") || [];
  }

  // ── ReikiHealing & VhirguVastu specific ──
  if (onModel === "ReikiHealing" || onModel === "VhirguVastu") {
    if (item.subTittle instanceof Map) {
      item.subTittle =
        item.subTittle.get(preferredLang) || item.subTittle.get("en") || "";
    }
  }

  // ── Pooja specific ──
  if (onModel === "Pooja") {
    if (item.shortDescription instanceof Map) {
      item.shortDescription =
        item.shortDescription.get(preferredLang) ||
        item.shortDescription.get("en") ||
        "";
    }
    if (item.about instanceof Map) {
      item.about =
        item.about.get(preferredLang) || item.about.get("en") || "";
    }
    if (item.purpose instanceof Map) {
      item.purpose =
        item.purpose.get(preferredLang) || item.purpose.get("en") || "";
    }
  }

  // ── Product specific ──
  if (onModel === "Product") {
    if (item.specification instanceof Map) {
      const langSpec =
        item.specification.get(preferredLang) ||
        item.specification.get("en");
      item.specification =
        langSpec instanceof Map ? Object.fromEntries(langSpec) : {};
    }
  }

  return item;
};

// ====================== GET MY SUGGESTED PRODUCTS (For User) ======================
exports.getMySuggestions = catchAsync(async (req, res, next) => {
  const userId = req.user._id; // ✅ Fix: user ke liye filter, astrologer ke liye nahi
  const { page: currentPage = 1, limit: currentLimit = 10 } = req.query;
  const preferredLang = req.user.preferredLanguage || "en";

  const query = { user: userId }; // ✅ Fix: sirf is user ke suggestions

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    SuggestedProduct,
    null,
    query
  );

  const suggestions = await SuggestedProduct.find(query)
    .populate("user", "name displayName")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatSession")
    .populate("item") // refPath "onModel" se automatically sahi model use karega
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const formatted = suggestions.map((suggestion) => {
    const obj = suggestion.toObject();
    const onModel = obj.onModel; // "Pooja" | "Product" | "ReikiHealing" | "VhirguVastu"

    // ── Localize Astrologer ──
    if (obj.astrologer) {
      obj.astrologer.name =
        getLocalizedValue(suggestion.astrologer?.name, preferredLang) || "";
      obj.astrologer.displayName =
        getLocalizedValue(
          suggestion.astrologer?.displayName,
          preferredLang
        ) || "";
    }

    // ── Localize User ──
    if (obj.user) {
      obj.user.name =
        getLocalizedValue(suggestion.user?.name, preferredLang) || "";
    }

    // ✅ Fix: item array hai, isliye map karo — aur onModel pass karo
    if (Array.isArray(obj.item)) {
      obj.item = obj.item.map((singleItem) =>
        localizeItem(singleItem, onModel, preferredLang)
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Suggested products fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage),
    limit: Number(limit),
    data: formatted,
    usedLanguage: preferredLang,
  });
});

// ====================== GET SINGLE SUGGESTED PRODUCT (For User) ======================
exports.getMySuggestion = catchAsync(async (req, res, next) => {
  const userId = req.user._id; // ✅ Fix: astrologerId tha, userId hona chahiye
  const preferredLang = req.user.preferredLanguage || "en";

  const suggestion = await SuggestedProduct.findOne({
    _id: req.params.id,
    user: userId, // ✅ Fix: user se match karo, astrologer se nahi
  })
    .populate("user", "name displayName")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatSession")
    .populate("item");

  if (!suggestion) {
    return next(new AppError("Suggested product not found", 404));
  }

  const obj = suggestion.toObject();
  const onModel = obj.onModel;

  // ── Localize Astrologer ──
  if (obj.astrologer) {
    obj.astrologer.name =
      getLocalizedValue(suggestion.astrologer?.name, preferredLang) || "";
    obj.astrologer.displayName =
      getLocalizedValue(
        suggestion.astrologer?.displayName,
        preferredLang
      ) || "";
  }

  // ── Localize User ──
  if (obj.user) {
    obj.user.name =
      getLocalizedValue(suggestion.user?.name, preferredLang) || "";
  }

  // ✅ Fix: item array hai, map karo — onModel pass karo
  if (Array.isArray(obj.item)) {
    obj.item = obj.item.map((singleItem) =>
      localizeItem(singleItem, onModel, preferredLang)
    );
  }

  res.status(200).json({
    status: true,
    message: "Suggested product detail fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});