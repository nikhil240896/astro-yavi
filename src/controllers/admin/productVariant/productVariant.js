const ProductVariant = require("../../../models/productVariant");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== CREATE ======================
exports.createProductVariant = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    price = 0,
    sellPrice = 0,
    internationalPrice = 0,
    internationalSellPrice = 0,
    stock,
    lowStockThreshold,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Variant name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const variantData = {
    name: strToMap(name),
    description: strToMap(description),
    price: Number(price),
    sellPrice: Number(sellPrice),
    internationalPrice: Number(internationalPrice),
    internationalSellPrice: Number(internationalSellPrice),
    stock: Number(stock),
    lowStockThreshold: Number(lowStockThreshold),
  };

  const newVariant = await ProductVariant.create(variantData);

  // Flatten response
  const responseLang = lang || "en";
  const flat = newVariant.toObject();

  flat.name = getLocalizedValue(newVariant.name, responseLang) || "";
  flat.description = getLocalizedValue(newVariant.description, responseLang) || "";

  res.status(201).json({
    status: true,
    message: "Product Variant created successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== UPDATE ======================
exports.updateProductVariant = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    price,
    sellPrice,
    internationalPrice,
    internationalSellPrice,
    stock,
    lowStockThreshold,
    lang = "en",
  } = req.body;

  const variantId = req.params.id;

  const variant = await ProductVariant.findById(variantId);
  if (!variant) return next(new AppError("Product Variant not found", 404));

  const variantData = {};

  // Helper to update Map fields
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    variantData[fieldName] = new Map(variant[fieldName] || []);
    variantData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("description", description);

  if (price !== undefined) variantData.price = Number(price);
  if (stock !== undefined) variantData.stock = Number(stock);
  if (lowStockThreshold !== undefined) variantData.lowStockThreshold = Number(lowStockThreshold);
  if (sellPrice !== undefined) variantData.sellPrice = Number(sellPrice);
  if (internationalPrice !== undefined) variantData.internationalPrice = Number(internationalPrice);
  if (internationalSellPrice !== undefined) variantData.internationalSellPrice = Number(internationalSellPrice);

  const updatedVariant = await ProductVariant.findByIdAndUpdate(
    variantId,
    variantData,
    { new: true, runValidators: true }
  );

  const responseLang = lang || "en";
  const flat = updatedVariant.toObject();

  flat.name = getLocalizedValue(updatedVariant.name, responseLang) || "";
  flat.description = getLocalizedValue(updatedVariant.description, responseLang) || "";

  res.status(200).json({
    status: true,
    message: "Product Variant updated successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ====================== GET ALL ======================
exports.getAllProductVariants = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, lang = "en" } = req.query;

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

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ProductVariant,
    null,
    query
  );

  const variants = await ProductVariant.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = variants.map((variant) => {
    const obj = variant.toObject();
    obj.name = getLocalizedValue(variant.name, preferredLang) || "";
    obj.description = getLocalizedValue(variant.description, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Product Variants fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

exports.getAllProductVariantsExcel = catchAsync(async (req, res) => {
  const { search, lang = "en" } = req.query;

  let query = {};

  // ─── Search Filter ───
  if (search?.trim()) {
    const regex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
  }

  // ─── Fetch All Product Variants (No Pagination) ───
  const variants = await ProductVariant.find(query).sort({
    createdAt: -1,
  });

  const preferredLang = lang || "en";

  // ─── Localization ───
  const flattened = variants.map((variant) => {
    const obj = variant.toObject();

    obj.name = getLocalizedValue(variant.name, preferredLang) || "";
    obj.description =
      getLocalizedValue(variant.description, preferredLang) || "";

    return obj;
  });

  // ─── Response ───
  res.status(200).json({
    status: true,
    totalResult: flattened.length,
    message: "Product Variants fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getProductVariant = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;
  const variant = await ProductVariant.findById(req.params.id);

  if (!variant) return next(new AppError("Product Variant not found", 404));

  const obj = variant.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(variant.name, preferredLang) || "";
  obj.description = getLocalizedValue(variant.description, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Product Variant fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteProductVariant = catchAsync(async (req, res, next) => {
  const variant = await ProductVariant.findById(req.params.id);

  if (!variant) return next(new AppError("Product Variant not found", 404));

  await ProductVariant.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Product Variant deleted successfully",
    data: null,
  });
});