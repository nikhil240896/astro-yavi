const Spirtual = require("../../../models/spirtual");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE SPIRTUAL (Admin) ======================
exports.createSpirtual = catchAsync(async (req, res, next) => {
  const {
    name,
    skill,
    astrologer,
    product,
    pooja,
    status = true,
    lang = "en",
  } = req.body;

  if (!astrologer) return next(new AppError("Astrologer ID is required", 400));
  if (!name) return next(new AppError("Name is required", 400));
  if (!product && !pooja)
    return next(new AppError("Either Product or Pooja is required", 400));
  if (product && pooja)
    return next(new AppError("Only one of Product or Pooja is allowed", 400));

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  let skillMap = new Map();
  if (skill) {
    try {
      const skillArray = Array.isArray(skill) ? skill : JSON.parse(skill);
      if (Array.isArray(skillArray)) {
        skillMap.set(lang, skillArray);
      }
    } catch (err) {
      return next(new AppError("Invalid skill format", 400));
    }
  }

  const spirtualData = {
    name: strToMap(name),
    skill: skillMap,
    astrologer,
    product: product || undefined,
    pooja: pooja || undefined,
    status: Boolean(status),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      spirtualData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = spirtualData.image;
    } else {
      return next(new AppError("Image is required", 400));
    }

    const newSpirtual = await Spirtual.create(spirtualData);

    const responseLang = lang || "en";
    const flat = newSpirtual.toObject();

    flat.name = getLocalizedValue(newSpirtual.name, responseLang) || "";
    flat.skill = newSpirtual.skill?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "Spirtual item created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );
    return next(err);
  }
});

// ====================== UPDATE SPIRTUAL ======================
exports.updateSpirtual = catchAsync(async (req, res, next) => {
  const { name, skill, product, pooja, status, lang = "en" } = req.body;

  const spirtualId = req.params.id;

  const spirtual = await Spirtual.findById(spirtualId);
  if (!spirtual) return next(new AppError("Spirtual item not found", 404));

  const spirtualData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    spirtualData[fieldName] = new Map(spirtual[fieldName] || []);
    spirtualData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);

  if (skill !== undefined) {
    try {
      const skillArray = Array.isArray(skill) ? skill : JSON.parse(skill);
      if (Array.isArray(skillArray)) {
        spirtualData.skill = new Map(spirtual.skill || []);
        spirtualData.skill.set(lang, skillArray);
      }
    } catch (err) {
      return next(new AppError("Invalid skill format", 400));
    }
  }

  if (product !== undefined || product !== "") spirtualData.product = product;
  if (pooja !== undefined || pooja !== "") spirtualData.pooja = pooja;
  if (status !== undefined) spirtualData.status = status;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newImg = req.uploadedFiles.image[0].cdnUrl;
      spirtualData.image = newImg;
      newImagePaths.image = newImg;

      if (spirtual.image) oldImagePaths.image = spirtual.image;
    }

    const updatedSpirtual = await Spirtual.findByIdAndUpdate(
      spirtualId,
      spirtualData,
      { new: true, runValidators: true },
    );

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedSpirtual.toObject();

    flat.name = getLocalizedValue(updatedSpirtual.name, responseLang) || "";
    flat.skill = updatedSpirtual.skill?.get(responseLang) || [];

    res.status(200).json({
      status: true,
      message: "Spirtual item updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );
    return next(err);
  }
});

// ====================== GET ALL SPIRTUAL ITEMS (Admin) ======================
exports.getAllSpirtualItems = catchAsync(async (req, res) => {
  const {
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
    astrologer,
  } = req.query;

  let query = {};
  if (status !== undefined) query.status = status === "true";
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
    .populate("product")
    .populate("pooja")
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
  const { lang = "en" } = req.query;

  const item = await Spirtual.findById(req.params.id)
    .populate("astrologer", "name displayName profileImage")
    .populate("product")
    .populate("pooja");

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

// ====================== DELETE SPIRTUAL ======================
exports.deleteSpirtual = catchAsync(async (req, res, next) => {
  const item = await Spirtual.findById(req.params.id);
  if (!item) return next(new AppError("Spirtual item not found", 404));

  if (item.image) {
    await deleteOldFiles(item.image).catch(console.error);
  }

  await Spirtual.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Spirtual item deleted successfully",
    data: null,
  });
});
