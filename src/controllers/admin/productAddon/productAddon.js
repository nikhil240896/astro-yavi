const ProductAddon = require("../../../models/productAddon");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== HELPER ======================
const flattenAddon = (addon, lang) => {
  const obj = addon.toObject();
  obj.name = getLocalizedValue(addon.name, lang) || "";
  obj.description = getLocalizedValue(addon.description, lang) || "";
  return obj;
};

// ====================== CREATE ======================
exports.createProductAddon = catchAsync(async (req, res, next) => {
  const { name, description, price, status = true, lang = "en" } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Product Addon name is required", 400));
  }

  if (price === undefined || price === null || price === "" || isNaN(Number(price))) {
    return next(new AppError("Valid addon price is required", 400));
  }

  if (Number(price) < 0) {
    return next(new AppError("Addon price cannot be negative", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const addonData = {
    name: strToMap(name),
    description: strToMap(description),
    price: Number(price),
    status: status === "true" || status === true,
  };

  const cleanupPaths = {};

  try {
    // ====================== IMAGE ======================
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      addonData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = addonData.image;
    } else {
      return next(new AppError("Product Addon image is required", 400));
    }

    const newAddon = await ProductAddon.create(addonData);

    const responseLang = lang || "en";

    res.status(201).json({
      status: true,
      message: "Product Addon created successfully",
      data: flattenAddon(newAddon, responseLang),
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );

    return next(err);
  }
});

// ====================== UPDATE ======================
exports.updateProductAddon = catchAsync(async (req, res, next) => {
  const { name, description, price, status, lang = "en" } = req.body;

  const addonId = req.params.id;

  const addon = await ProductAddon.findById(addonId);

  if (!addon) {
    return next(new AppError("Product Addon not found", 404));
  }

  const addonData = {};

  // ====================== TRANSLATABLE MAP FIELDS ======================
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;

    const trimmed = String(value).trim();
    if (!trimmed) return;

    addonData[fieldName] = new Map(addon[fieldName] || []);
    addonData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("description", description);

  // ====================== PRICE ======================
  if (price !== undefined) {
    if (price === "" || isNaN(Number(price)) || Number(price) < 0) {
      return next(new AppError("Valid addon price is required", 400));
    }

    addonData.price = Number(price);
  }

  // ====================== STATUS ======================
  if (status !== undefined) {
    addonData.status = status === "true" || status === true;
  }

  let oldImageToDelete = null;
  let newImageUploaded = null;

  try {
    // ====================== UPDATE IMAGE ======================
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      newImageUploaded = req.uploadedFiles.image[0].cdnUrl;
      addonData.image = newImageUploaded;

      // Delete old image only after successful DB update
      if (addon.image) {
        oldImageToDelete = addon.image;
      }
    }

    // ====================== UPDATE ======================
    const updatedAddon = await ProductAddon.findByIdAndUpdate(
      addonId,
      addonData,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedAddon) {
      return next(new AppError("Product Addon not found", 404));
    }

    // ====================== DELETE OLD IMAGE ======================
    if (oldImageToDelete) {
      await deleteOldFiles(oldImageToDelete).catch(console.error);
    }

    const responseLang = lang || "en";

    res.status(200).json({
      status: true,
      message: "Product Addon updated successfully",
      data: flattenAddon(updatedAddon, responseLang),
      usedLanguage: responseLang,
    });
  } catch (err) {
    // DB update failed -> remove newly uploaded image
    if (newImageUploaded) {
      await deleteOldFiles(newImageUploaded).catch(console.error);
    }

    return next(err);
  }
});

// ====================== GET ALL ======================
exports.getAllProductAddons = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
  } = req.query;

  let query = {};

  // ====================== SEARCH ======================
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

      { "description.en": regex },
      { "description.hi": regex },
      { "description.pa": regex },
      { "description.bn": regex },
    ];
  }

  // ====================== STATUS FILTER ======================
  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  // ====================== PAGINATION ======================
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ProductAddon,
    null,
    query
  );

  // ====================== FETCH ======================
  const addons = await ProductAddon.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = addons.map((addon) => flattenAddon(addon, preferredLang));

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Product Addons fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getProductAddon = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const addon = await ProductAddon.findById(req.params.id);

  if (!addon) {
    return next(new AppError("Product Addon not found", 404));
  }

  const preferredLang = lang || "en";

  res.status(200).json({
    status: true,
    message: "Product Addon fetched successfully",
    data: flattenAddon(addon, preferredLang),
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteProductAddon = catchAsync(async (req, res, next) => {
  const addon = await ProductAddon.findById(req.params.id);

  if (!addon) {
    return next(new AppError("Product Addon not found", 404));
  }

  const oldImage = addon.image;

  await ProductAddon.findByIdAndDelete(req.params.id);

  // Delete image from CDN/storage
  if (oldImage) {
    await deleteOldFiles(oldImage).catch(console.error);
  }

  res.status(200).json({
    status: true,
    message: "Product Addon deleted successfully",
    data: null,
  });
});