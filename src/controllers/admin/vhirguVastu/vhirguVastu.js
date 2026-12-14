
const VhirguVastu = require("../../../models/bhirguVastu");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE VHIRGU VASTU ======================
exports.createVhirguVastu = catchAsync(async (req, res, next) => {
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

  const vastuData = {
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
      vastuData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
      cleanupPaths.thumbImage = vastuData.thumbImage;
    } else {
      return next(new AppError("Thumbnail image is required", 400));
    }

    if (req.uploadedFiles?.image?.length) {
      vastuData.image = req.uploadedFiles.image.map((file) => file.cdnUrl);
      cleanupPaths.image = [...vastuData.image];
    }

    const newVastu = await VhirguVastu.create(vastuData);

    const responseLang = lang || "en";
    const flat = newVastu.toObject();

    flat.name = getLocalizedValue(newVastu.name, responseLang) || "";
    flat.subTittle = getLocalizedValue(newVastu.subTittle, responseLang) || "";
    flat.description =
      getLocalizedValue(newVastu.description, responseLang) || "";
    flat.benefits = newVastu.benefits?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "Vhirgu Vastu created successfully",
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

// ====================== UPDATE VHIRGU VASTU ======================
exports.updateVhirguVastu = catchAsync(async (req, res, next) => {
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

  const vastuId = req.params.id;

  const vastu = await VhirguVastu.findById(vastuId);
  if (!vastu) return next(new AppError("Vhirgu Vastu not found", 404));

  const vastuData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    vastuData[fieldName] = new Map(vastu[fieldName] || []);
    vastuData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("subTittle", subTittle);
  updateMapField("description", description);

  if (benefits !== undefined) {
    try {
      const benefitsArray = Array.isArray(benefits)
        ? benefits
        : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        vastuData.benefits = new Map(vastu.benefits || []);
        vastuData.benefits.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  if (price !== undefined) vastuData.price = Number(price);
  if (sellPrice !== undefined) vastuData.sellPrice = Number(sellPrice);
  if (gst !== undefined) vastuData.gst = Number(gst);
  if (priority !== undefined) vastuData.priority = Number(priority);
  if (status !== undefined) vastuData.status = status;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newThumb = req.uploadedFiles.thumbImage[0].cdnUrl;
      vastuData.thumbImage = newThumb;
      newImagePaths.thumbImage = newThumb;
      if (vastu.thumbImage) oldImagePaths.thumbImage = vastu.thumbImage;
    }

    if (req.uploadedFiles?.image?.length) {
      const newImages = req.uploadedFiles.image.map((f) => f.cdnUrl);
      vastuData.image = newImages;
      newImagePaths.image = newImages;
      if (vastu.image?.length) oldImagePaths.image = vastu.image;
    }

    const updatedVastu = await VhirguVastu.findByIdAndUpdate(
      vastuId,
      vastuData,
      { new: true, runValidators: true },
    );

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedVastu.toObject();

    flat.name = getLocalizedValue(updatedVastu.name, responseLang) || "";
    flat.subTittle =
      getLocalizedValue(updatedVastu.subTittle, responseLang) || "";
    flat.description =
      getLocalizedValue(updatedVastu.description, responseLang) || "";
    flat.benefits = updatedVastu.benefits?.get(responseLang) || [];

    res.status(200).json({
      status: true,
      message: "Vhirgu Vastu updated successfully",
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
exports.getAllVhirguVastu = catchAsync(async (req, res) => {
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
  const { lang = "en" } = req.query;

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

// ====================== DELETE ======================
exports.deleteVhirguVastu = catchAsync(async (req, res, next) => {
  const vastu = await VhirguVastu.findById(req.params.id);
  if (!vastu) return next(new AppError("Vhirgu Vastu not found", 404));

  // if (vastu.thumbImage)
  //   await deleteOldFiles(vastu.thumbImage).catch(console.error);
  // if (vastu.image?.length) {
  //   await Promise.all(
  //     vastu.image.map((img) => deleteOldFiles(img).catch(console.error)),
  //   );
  // }

  // await VhirguVastu.findByIdAndDelete(req.params.id);

  vastu.status = false;
  await vastu.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Vhirgu Vastu deleted successfully",
    data: null,
  });
});
