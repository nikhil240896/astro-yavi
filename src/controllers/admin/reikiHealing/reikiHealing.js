const ReikiHealing = require("../../../models/reikiHealing");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE REIKI HEALING ======================
exports.createReikiHealing = catchAsync(async (req, res, next) => {
  const {
    name,
    subTittle,
    description,
    benefits,
    price,
    sellPrice,
    gst = 18,
    priority = 1,
    status = true,
    lang = "en",
  } = req.body;

  if (!name?.trim()) return next(new AppError("Name is required", 400));
  if (!price || !sellPrice)
    return next(new AppError("Price and Sell Price are required", 400));

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // Benefits (Array)
  let benefitsMap = new Map();
  if (benefits) {
    try {
      const benefitsArray = Array.isArray(benefits)
        ? benefits
        : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        benefitsMap.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  const reikiData = {
    name: strToMap(name),
    subTittle: strToMap(subTittle),
    description: strToMap(description),
    benefits: benefitsMap,
    price: Number(price),
    sellPrice: Number(sellPrice),
    gst: Number(gst),
    priority: Number(priority),
    status: status,
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      reikiData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
      cleanupPaths.thumbImage = reikiData.thumbImage;
    } else {
      return next(new AppError("Thumbnail image is required", 400));
    }

    if (req.uploadedFiles?.image?.length) {
      reikiData.image = req.uploadedFiles.image.map((file) => file.cdnUrl);
      cleanupPaths.image = [...reikiData.image];
    }

    const newReiki = await ReikiHealing.create(reikiData);

    const responseLang = lang || "en";
    const flat = newReiki.toObject();

    flat.name = getLocalizedValue(newReiki.name, responseLang) || "";
    flat.subTittle = getLocalizedValue(newReiki.subTittle, responseLang) || "";
    flat.description =
      getLocalizedValue(newReiki.description, responseLang) || "";
    flat.benefits = newReiki.benefits?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "Reiki Healing created successfully",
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

// ====================== UPDATE REIKI HEALING ======================
exports.updateReikiHealing = catchAsync(async (req, res, next) => {
  const {
    name,
    subTittle,
    description,
    benefits,
    price,
    sellPrice,
    gst,
    priority,
    status,
    lang = "en",
  } = req.body;

  const reikiId = req.params.id;

  const reiki = await ReikiHealing.findById(reikiId);
  if (!reiki) return next(new AppError("Reiki Healing not found", 404));

  const reikiData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    reikiData[fieldName] = new Map(reiki[fieldName] || []);
    reikiData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("subTittle", subTittle);
  updateMapField("description", description);

  // Benefits Update
  if (benefits !== undefined) {
    try {
      const benefitsArray = Array.isArray(benefits)
        ? benefits
        : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        reikiData.benefits = new Map(reiki.benefits || []);
        reikiData.benefits.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  if (price !== undefined) reikiData.price = Number(price);
  if (sellPrice !== undefined) reikiData.sellPrice = Number(sellPrice);
  if (gst !== undefined) reikiData.gst = Number(gst);
  if (priority !== undefined) reikiData.priority = Number(priority);
  if (status !== undefined) reikiData.status = status;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newThumb = req.uploadedFiles.thumbImage[0].cdnUrl;
      reikiData.thumbImage = newThumb;
      newImagePaths.thumbImage = newThumb;
      if (reiki.thumbImage) oldImagePaths.thumbImage = reiki.thumbImage;
    }

    if (req.uploadedFiles?.image?.length) {
      const newImages = req.uploadedFiles.image.map((f) => f.cdnUrl);
      reikiData.image = newImages;
      newImagePaths.image = newImages;
      if (reiki.image?.length) oldImagePaths.image = reiki.image;
    }

    const updatedReiki = await ReikiHealing.findByIdAndUpdate(
      reikiId,
      reikiData,
      { new: true, runValidators: true },
    );

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedReiki.toObject();

    flat.name = getLocalizedValue(updatedReiki.name, responseLang) || "";
    flat.subTittle =
      getLocalizedValue(updatedReiki.subTittle, responseLang) || "";
    flat.description =
      getLocalizedValue(updatedReiki.description, responseLang) || "";
    flat.benefits = updatedReiki.benefits?.get(responseLang) || [];

    res.status(200).json({
      status: true,
      message: "Reiki Healing updated successfully",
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

// ====================== GET ALL ======================
exports.getAllReikiHealings = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
  } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [{ "name.en": regex }, { "name.hi": regex }];
  }

  if (status !== undefined) query.status = status === "true";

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

// ====================== DELETE ======================
exports.deleteReikiHealing = catchAsync(async (req, res, next) => {
  const reiki = await ReikiHealing.findById(req.params.id);
  if (!reiki) return next(new AppError("Reiki Healing not found", 404));

  // if (reiki.thumbImage)
  //   await deleteOldFiles(reiki.thumbImage).catch(console.error);
  // if (reiki.image?.length) {
  //   await Promise.all(
  //     reiki.image.map((img) => deleteOldFiles(img).catch(console.error)),
  //   );
  // }

  // await ReikiHealing.findByIdAndDelete(req.params.id);
  reiki.status = false;
  await reiki.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Reiki Healing deleted successfully",
    data: null,
  });
});
