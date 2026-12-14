const Product = require("../../../models/product");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== HELPER: flatten product addons ======================
const flattenAddons = (addons, lang) => {
  if (!Array.isArray(addons)) return [];

  return addons.map((addon) => {
    const a = addon.toObject ? addon.toObject() : addon;
    a.name = getLocalizedValue(addon.name, lang) || "";
    a.description = getLocalizedValue(addon.description, lang) || "";
    return a;
  });
};

// ====================== GET ALL PRODUCTS ======================
exports.getAllProducts = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    category,
    subCategory,
    status,
    isFeatured,
  } = req.query;

  const lang = req.user?.preferredLanguage || req.query.lang || "en";

  let query = {
    productVariant: { $exists: true, $ne: [] },
  };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "benefits.en": regex },
      { "benefits.hi": regex },
    ];
  }

  if (category) query.category = category;
  if (subCategory) query.subCategory = subCategory;

  if (isFeatured) query.isFeatured = true;

  // status filter
  if (status !== undefined && status !== "") {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Product,
    null,
    query,
  );

  const products = await Product.find(query)
    .populate("category")
    .populate("subCategory")
    .populate("productVariant")
    .populate("productAddons")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = products.map((product) => {
    const obj = product.toObject();

    obj.name = getLocalizedValue(product.name, preferredLang) || "";
    obj.benefits = product.benefits?.get(preferredLang) || [];
    obj.description =
      getLocalizedValue(product.description, preferredLang) || "";

    // Specification as Key-Value Object
    obj.specification = {};
    if (product.specification && product.specification.get(preferredLang)) {
      obj.specification = Object.fromEntries(
        product.specification.get(preferredLang),
      );
    }

    // Category
    if (obj.category) {
      obj.category.name =
        getLocalizedValue(product.category?.name, preferredLang) || "";
      obj.category.title =
        getLocalizedValue(product.category?.title, preferredLang) || "";
    }

    // SubCategory (full localization)
    if (obj.subCategory) {
      obj.subCategory.name =
        getLocalizedValue(product.subCategory?.name, preferredLang) || "";
      obj.subCategory.title =
        getLocalizedValue(product.subCategory?.title, preferredLang) || "";
      obj.subCategory.description =
        getLocalizedValue(product.subCategory?.description, preferredLang) ||
        "";
      obj.subCategory.badge =
        getLocalizedValue(product.subCategory?.badge, preferredLang) || "";

      // tags → simple array according to language
      obj.subCategory.tags =
        product.subCategory?.tags?.get(preferredLang) || [];
    }

    // Product Variants
    if (obj.productVariant && Array.isArray(obj.productVariant)) {
      obj.productVariant = obj.productVariant.map((variant) => {
        const v = variant.toObject ? variant.toObject() : variant;
        v.name = getLocalizedValue(variant.name, preferredLang) || "";
        v.description =
          getLocalizedValue(variant.description, preferredLang) || "";
        return v;
      });
    }

    // ✅ FIX: Product Addons ko localize karo
    obj.productAddons = flattenAddons(product.productAddons, preferredLang);

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Products fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE PRODUCT ======================
exports.getProduct = catchAsync(async (req, res, next) => {
  const lang = req.user?.preferredLanguage || req.query.lang || "en";

  const product = await Product.findById(req.params.id)
    .populate("category")
    .populate("subCategory")
    .populate("productVariant")
    .populate("productAddons");

  if (!product) return next(new AppError("Product not found", 404));

  const obj = product.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(product.name, preferredLang) || "";
  obj.benefits = product.benefits?.get(preferredLang) || [];
  obj.description = getLocalizedValue(product.description, preferredLang) || "";

  // Specification as Key-Value
  obj.specification = {};
  if (product.specification && product.specification.get(preferredLang)) {
    obj.specification = Object.fromEntries(
      product.specification.get(preferredLang),
    );
  }

  // Category
  if (obj.category) {
    obj.category.name =
      getLocalizedValue(product.category?.name, preferredLang) || "";
    obj.category.title =
      getLocalizedValue(product.category?.title, preferredLang) || "";
  }

  // SubCategory (full localization)
  if (obj.subCategory) {
    obj.subCategory.name =
      getLocalizedValue(product.subCategory?.name, preferredLang) || "";
    obj.subCategory.title =
      getLocalizedValue(product.subCategory?.title, preferredLang) || "";
    obj.subCategory.description =
      getLocalizedValue(product.subCategory?.description, preferredLang) || "";
    obj.subCategory.badge =
      getLocalizedValue(product.subCategory?.badge, preferredLang) || "";

    // tags → simple array according to language
    obj.subCategory.tags = product.subCategory?.tags?.get(preferredLang) || [];
  }

  // Product Variants
  if (obj.productVariant && Array.isArray(obj.productVariant)) {
    obj.productVariant = obj.productVariant.map((variant) => {
      const v = variant.toObject ? variant.toObject() : variant;
      v.name = getLocalizedValue(variant.name, preferredLang) || "";
      v.description =
        getLocalizedValue(variant.description, preferredLang) || "";
      return v;
    });
  }

  // Product Addons
  obj.productAddons = flattenAddons(product.productAddons, preferredLang);

  res.status(200).json({
    status: true,
    message: "Product fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});
